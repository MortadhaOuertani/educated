package tn.tekup.unitek.finances.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.assiduite.api.AttendanceDirectory;
import tn.tekup.unitek.assiduite.api.TeacherHoursInfo;
import tn.tekup.unitek.emploidutemps.api.ScheduleDirectory;
import tn.tekup.unitek.emploidutemps.api.SessionInfo;
import tn.tekup.unitek.examens.api.ExamDirectory;
import tn.tekup.unitek.examens.api.InvigilationInfo;
import tn.tekup.unitek.finances.api.TeacherFeesReady;
import tn.tekup.unitek.finances.domain.TeacherFeeKind;
import tn.tekup.unitek.finances.domain.TeacherPayment;
import tn.tekup.unitek.finances.domain.TeacherPaymentLine;
import tn.tekup.unitek.finances.domain.TeacherPaymentLineRepository;
import tn.tekup.unitek.finances.domain.TeacherPaymentRepository;
import tn.tekup.unitek.finances.domain.TeacherPaymentStatus;
import tn.tekup.unitek.parametrage.api.AcademicPeriodInfo;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.pedagogie.api.TeacherPayTerms;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;
import tn.tekup.unitek.shared.domain.Money;
import tn.tekup.unitek.shared.events.WorkSubmitted;
import tn.tekup.unitek.stages.api.InternshipDirectory;
import tn.tekup.unitek.stages.api.JuryDutyInfo;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.tenant.TenantContext;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/**
 * Honoraires enseignants, paid once per semester from each teacher's grade prices (see {@link TeacherFeeRules} for who
 * is paid for what). Paid work: validated hours taught, published invigilations, PFE students (in the semester their
 * internship is approved) and jury seats at defenses.
 * <p>
 * A sheet goes to the teacher (PENDING), who confirms it (CONFIRMED, it can then be paid) or flags wrong lines
 * (CLAIMED). The staff fix the cause and recalculate: the sheet is cancelled and a new one goes back to the teacher.
 * Cancelled work can be paid again; the same work is never in two live sheets.
 */
@Service
@Transactional
public class TeacherPaymentService {

    private final TeacherPaymentRepository payments;
    private final TeacherPaymentLineRepository lines;
    private final AttendanceDirectory attendance;
    private final TeachingDirectory teaching;
    private final ScheduleDirectory schedule;
    private final ExamDirectory exams;
    private final InternshipDirectory internships;
    private final ParametrageDirectory parametrage;
    private final CurrentUserProvider currentUserProvider;
    private final ApplicationEventPublisher events;

    public TeacherPaymentService(TeacherPaymentRepository payments, TeacherPaymentLineRepository lines,
            AttendanceDirectory attendance, TeachingDirectory teaching, ScheduleDirectory schedule, ExamDirectory exams,
            InternshipDirectory internships, ParametrageDirectory parametrage, CurrentUserProvider currentUserProvider,
            ApplicationEventPublisher events) {
        this.payments = payments;
        this.lines = lines;
        this.attendance = attendance;
        this.teaching = teaching;
        this.schedule = schedule;
        this.exams = exams;
        this.internships = internships;
        this.parametrage = parametrage;
        this.currentUserProvider = currentUserProvider;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public List<TeacherPayment> list(UUID teacherId) {
        return teacherId == null ? payments.findAllByOrderByCreatedAtDesc()
                : payments.findAllByTeacherIdOrderByPeriodFromDesc(teacherId);
    }

    /**
     * Générer les honoraires du semestre: a sheet for every active teacher with unpaid work in the semester, sent to
     * the teacher to check. Work already in a live sheet is left out, so generating again only adds new work.
     */
    public List<TeacherPayment> generateSemester(UUID periodId) {
        AcademicPeriodInfo period = period(periodId);
        PeriodWork work = periodWork(period.startDate(), period.endDate());
        List<TeacherPayment> created = new ArrayList<>();
        for (TeacherPayTerms terms : teaching.payTermsOfActiveTeachers()) {
            List<TeacherPaymentLine> unpaid = unpaid(terms, period.startDate(), period.endDate(), work);
            if (!unpaid.isEmpty()) {
                created.add(send(sheet(terms.teacherId(), period, unpaid), period));
            }
        }
        return created;
    }

    /** One teacher's fees between two dates (a sheet of his unpaid work, sent to him to check). */
    public TeacherPayment prepare(UUID teacherId, LocalDate from, LocalDate to) {
        TeacherPayTerms terms = terms(teacherId);
        List<TeacherPaymentLine> unpaid = unpaid(terms, from, to, periodWork(from, to));
        if (unpaid.isEmpty()) {
            throw new BusinessRuleException("teacherPayment.nothingToPay", "No unpaid work to pay in this period.");
        }
        TeacherPayment payment = sheet(teacherId, null, unpaid);
        payment.setPeriodFrom(from);
        payment.setPeriodTo(to);
        return send(payment, null);
    }

    /**
     * What the teacher is paid for in a semester so far, line by line, whether or not it is in a sheet yet: his page
     * shows it while the semester goes on.
     */
    @Transactional(readOnly = true)
    public List<TeacherPaymentLine> workOf(UUID teacherId, UUID periodId) {
        AcademicPeriodInfo period = period(periodId);
        return feeLines(terms(teacherId), period.startDate(), period.endDate(),
                periodWork(period.startDate(), period.endDate()));
    }

    /** The teacher says every line of his sheet is correct: it can now be paid. */
    public TeacherPayment confirm(UUID id, UUID teacherId) {
        TeacherPayment payment = sheetOf(id, teacherId);
        payment.setStatus(TeacherPaymentStatus.CONFIRMED);
        payment.setConfirmedAt(Instant.now());
        events.publishEvent(new WorkSubmitted(TenantContext.requireEstablishment(), "TeacherPayment", id));
        return payment;
    }

    /** The teacher flags lines as wrong, each with a comment: the staff fix the cause and recalculate. */
    public TeacherPayment claim(UUID id, UUID teacherId, Map<UUID, String> comments) {
        TeacherPayment payment = sheetOf(id, teacherId);
        if (comments.isEmpty() || comments.values().stream().anyMatch(c -> c == null || c.isBlank())) {
            throw new BusinessRuleException("teacherPayment.claimComment", "Say what is wrong on each flagged line.");
        }
        for (TeacherPaymentLine line : payment.getLines()) {
            String comment = comments.get(line.getId());
            line.setClaimComment(comment == null ? null : comment.trim());
        }
        if (payment.getLines().stream().filter(l -> l.getClaimComment() != null).count() != comments.size()) {
            throw new BusinessRuleException("teacherPayment.claimLine", "A flagged line is not on this sheet.");
        }
        payment.setStatus(TeacherPaymentStatus.CLAIMED);
        payment.setClaimedAt(Instant.now());
        events.publishEvent(new WorkSubmitted(TenantContext.requireEstablishment(), "TeacherPayment", id));
        return payment;
    }

    /**
     * Recalculer, once the cause of a claim is fixed (hours validated, an invigilation corrected...): the sheet is
     * cancelled and a new one, from the work as it is now, goes back to the teacher. Returns it, or nothing when there
     * is no longer anything to pay.
     */
    public Optional<TeacherPayment> recalculate(UUID id) {
        TeacherPayment old = payment(id);
        if (old.getStatus() == TeacherPaymentStatus.PAID || old.getStatus() == TeacherPaymentStatus.CANCELLED) {
            throw new BusinessRuleException("teacherPayment.notOpen", "Only a sheet not paid yet can be recalculated.");
        }
        old.setStatus(TeacherPaymentStatus.CANCELLED);
        old.setCancelledAt(Instant.now());
        payments.flush();
        List<TeacherPaymentLine> unpaid = unpaid(terms(old.getTeacherId()), old.getPeriodFrom(), old.getPeriodTo(),
                periodWork(old.getPeriodFrom(), old.getPeriodTo()));
        if (unpaid.isEmpty()) {
            return Optional.empty();
        }
        AcademicPeriodInfo period = old.getAcademicPeriodId() == null ? null : period(old.getAcademicPeriodId());
        TeacherPayment fresh = sheet(old.getTeacherId(), period, unpaid);
        fresh.setPeriodFrom(old.getPeriodFrom());
        fresh.setPeriodTo(old.getPeriodTo());
        return Optional.of(send(fresh, period));
    }

    /** Payer: only a sheet the teacher confirmed. */
    public TeacherPayment pay(UUID id) {
        TeacherPayment payment = payment(id);
        if (payment.getStatus() != TeacherPaymentStatus.CONFIRMED) {
            throw new BusinessRuleException("teacherPayment.notConfirmed",
                    "The teacher must confirm the sheet before it is paid.");
        }
        payment.setStatus(TeacherPaymentStatus.PAID);
        payment.setPaidAt(Instant.now());
        payment.setPaidByUserId(currentUserProvider.require().userId());
        return payment;
    }

    /** Annuler: the work becomes payable again. */
    public TeacherPayment cancel(UUID id) {
        TeacherPayment payment = payment(id);
        if (payment.getStatus() == TeacherPaymentStatus.CANCELLED) {
            throw new BusinessRuleException("teacherPayment.cancelled", "This payment is already cancelled.");
        }
        payment.setStatus(TeacherPaymentStatus.CANCELLED);
        payment.setCancelledAt(Instant.now());
        return payment;
    }

    /** Saves a new sheet and tells the teacher it is ready to check. */
    private TeacherPayment send(TeacherPayment payment, AcademicPeriodInfo period) {
        TeacherPayment saved = payments.save(payment);
        events.publishEvent(new TeacherFeesReady(TenantContext.requireEstablishment(), saved.getId(),
                saved.getTeacherId(), period == null ? null : period.name(), saved.getTotalAmount().amount()));
        return saved;
    }

    /** The teacher's own sheet, still waiting for his answer. */
    private TeacherPayment sheetOf(UUID id, UUID teacherId) {
        TeacherPayment payment = payment(id);
        if (!payment.getTeacherId().equals(teacherId)) {
            throw new NotFoundException("TeacherPayment", id);
        }
        if (payment.getStatus() != TeacherPaymentStatus.PENDING) {
            throw new BusinessRuleException("teacherPayment.answered", "This sheet is not waiting for your answer.");
        }
        return payment;
    }

    private TeacherPayTerms terms(UUID teacherId) {
        return teaching.payTermsOf(teacherId).orElseThrow(() -> new NotFoundException("Teacher", teacherId));
    }

    private AcademicPeriodInfo period(UUID periodId) {
        return parametrage.findAcademicPeriod(periodId)
                .orElseThrow(() -> new NotFoundException("AcademicPeriod", periodId));
    }

    /** The work of all teachers in the period that is not per teacher: invigilations and jury seats. */
    private record PeriodWork(LocalTime eveningStart, List<InvigilationInfo> invigilations,
            List<JuryDutyInfo> juryDuties) {
    }

    /** Invigilations and jury seats already done in the period (planned ones are paid once they happen). */
    private PeriodWork periodWork(LocalDate from, LocalDate to) {
        LocalDate until = TeacherFeeRules.doneBy(to, LocalDate.now());
        return new PeriodWork(schedule.eveningStart(), exams.invigilationsBetween(from, until),
                internships.juryDutiesBetween(from, until));
    }

    /** The teacher's paid work in the period not yet in a live sheet. */
    private List<TeacherPaymentLine> unpaid(TeacherPayTerms t, LocalDate from, LocalDate to, PeriodWork work) {
        return feeLines(t, from, to, work).stream()
                .filter(l -> !lines.existsByKindAndSourceIdAndPayment_TeacherIdAndPayment_StatusNot(l.getKind(),
                        l.getSourceId(), t.teacherId(), TeacherPaymentStatus.CANCELLED))
                .toList();
    }

    /** All the teacher's paid work in the period, as fee lines (not saved). */
    private List<TeacherPaymentLine> feeLines(TeacherPayTerms t, LocalDate from, LocalDate end, PeriodWork work) {
        LocalDate to = TeacherFeeRules.doneBy(end, LocalDate.now());
        List<TeacherPaymentLine> result = new ArrayList<>();
        boolean permanent = t.permanent();

        List<TeacherHoursInfo> hours = attendance.validatedTeacherHours(t.teacherId(), from, to);
        Map<UUID, SessionInfo> sessions = schedule.findSessions(hours.stream().map(TeacherHoursInfo::sessionId)
                .filter(Objects::nonNull).toList()).stream().collect(Collectors.toMap(SessionInfo::id, Function.identity()));
        for (TeacherHoursInfo h : hours) {
            SessionInfo session = sessions.get(h.sessionId());
            boolean evening = session != null && TeacherFeeRules.isEvening(session.startTime(), work.eveningStart());
            if (TeacherFeeRules.paysWork(permanent, evening)) {
                TeacherPaymentLine line = line(evening ? TeacherFeeKind.TEACHING_EVENING : TeacherFeeKind.TEACHING_DAY,
                        h.id(), h.date(), h.hours(), evening ? t.eveningRate() : t.dayRate(),
                        evening ? "Enseignement du soir" : "Enseignement du jour");
                line.setTeacherAttendanceId(h.id());
                result.add(line);
            }
        }

        for (InvigilationInfo i : work.invigilations()) {
            boolean evening = TeacherFeeRules.isEvening(i.startTime(), work.eveningStart());
            if (t.teacherId().equals(i.teacherId()) && TeacherFeeRules.paysWork(permanent, evening)) {
                result.add(line(evening ? TeacherFeeKind.INVIGILATION_EVENING : TeacherFeeKind.INVIGILATION_DAY, i.id(),
                        i.date(), TeacherFeeRules.examHours(i.durationMinutes(), i.startTime(), i.endTime()),
                        evening ? t.eveningInvigilationRate() : t.invigilationRate(),
                        evening ? "Surveillance du soir" : "Surveillance du jour"));
            }
        }

        // PFE students: ranked in the order their internships were approved, within each academic year.
        Map<UUID, Integer> rankInYear = new HashMap<>();
        for (var s : internships.pfeSupervisionsOf(t.teacherId())) {
            int rank = rankInYear.merge(s.academicYearId() == null ? t.teacherId() : s.academicYearId(), 1,
                    Integer::sum);
            boolean inPeriod = !s.approvedOn().isBefore(from) && !s.approvedOn().isAfter(to);
            if (inPeriod && TeacherFeeRules.paysSupervision(permanent, rank, t.studentsToSupervise())) {
                result.add(line(TeacherFeeKind.SUPERVISION, s.internshipId(), s.approvedOn(), BigDecimal.ONE,
                        t.supervisionRate(), "Encadrement PFE (étudiant n° " + rank + ") : " + s.title()));
            }
        }

        for (var d : work.juryDuties()) {
            boolean evening = TeacherFeeRules.isEvening(d.startTime(), work.eveningStart());
            if (t.teacherId().equals(d.teacherId()) && TeacherFeeRules.paysWork(permanent, evening)) {
                result.add(line(d.reporter() ? TeacherFeeKind.REPORTER : TeacherFeeKind.JURY, d.defenseId(), d.date(),
                        BigDecimal.ONE, d.reporter() ? t.reporterRate() : t.juryRate(),
                        (d.reporter() ? "Rapporteur PFE : " : "Jury PFE : ") + d.title()));
            }
        }

        return result;
    }

    private static TeacherPaymentLine line(TeacherFeeKind kind, UUID sourceId, LocalDate date, BigDecimal quantity,
            BigDecimal rate, String label) {
        TeacherPaymentLine line = new TeacherPaymentLine();
        line.setKind(kind);
        line.setSourceId(sourceId);
        line.setWorkDate(date);
        line.setQuantity(quantity);
        line.setRate(rate);
        line.setAmount(Money.tnd(TeacherFeeRules.amount(quantity, rate)));
        line.setLabel(label);
        return line;
    }

    private static TeacherPayment sheet(UUID teacherId, AcademicPeriodInfo period, List<TeacherPaymentLine> work) {
        TeacherPayment payment = new TeacherPayment();
        payment.setTeacherId(teacherId);
        if (period != null) {
            payment.setAcademicPeriodId(period.id());
            payment.setPeriodFrom(period.startDate());
            payment.setPeriodTo(period.endDate());
        }
        payment.setStatus(TeacherPaymentStatus.PENDING);
        BigDecimal hours = BigDecimal.ZERO;
        BigDecimal total = BigDecimal.ZERO;
        for (TeacherPaymentLine line : work) {
            line.setPayment(payment);
            payment.getLines().add(line);
            if (line.getKind() != TeacherFeeKind.SUPERVISION && line.getKind() != TeacherFeeKind.JURY
                    && line.getKind() != TeacherFeeKind.REPORTER) {
                hours = hours.add(line.getQuantity());
            }
            total = total.add(line.getAmount().amount());
        }
        payment.setTotalHours(hours);
        payment.setTotalAmount(Money.tnd(total));
        return payment;
    }

    private TeacherPayment payment(UUID id) {
        return payments.findById(id).orElseThrow(() -> new NotFoundException("TeacherPayment", id));
    }
}
