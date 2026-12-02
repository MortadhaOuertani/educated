package tn.tekup.unitek.finances.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.time.YearMonth;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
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
    private final TeachingDirectory teaching;
    private final TeacherFeeCalculator calculator;
    private final ParametrageDirectory parametrage;
    private final CurrentUserProvider currentUserProvider;
    private final ApplicationEventPublisher events;

    public TeacherPaymentService(TeacherPaymentRepository payments, TeacherPaymentLineRepository lines,
            TeachingDirectory teaching, TeacherFeeCalculator calculator, ParametrageDirectory parametrage,
            CurrentUserProvider currentUserProvider, ApplicationEventPublisher events) {
        this.payments = payments;
        this.lines = lines;
        this.teaching = teaching;
        this.calculator = calculator;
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
        LocalDate from = paidFrom(period);
        LocalDate to = paidTo(period);
        TeacherFeeCalculator.PeriodWork work = calculator.periodWork(from, to);
        List<TeacherPayment> created = new ArrayList<>();
        for (TeacherPayTerms terms : teaching.payTermsOfActiveTeachers()) {
            List<TeacherPaymentLine> unpaid = unpaid(terms, from, to, work);
            if (!unpaid.isEmpty()) {
                created.add(send(sheet(terms.teacherId(), period, unpaid), period));
            }
        }
        return created;
    }

    /** One teacher's fees between two dates (a sheet of his unpaid work, sent to him to check). */
    public TeacherPayment prepare(UUID teacherId, LocalDate from, LocalDate to) {
        TeacherPayTerms terms = terms(teacherId);
        List<TeacherPaymentLine> unpaid = unpaid(terms, from, to, calculator.periodWork(from, to));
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
        return calculator.feeLines(terms(teacherId), paidFrom(period), paidTo(period),
                calculator.periodWork(paidFrom(period), paidTo(period)));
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
                calculator.periodWork(old.getPeriodFrom(), old.getPeriodTo()));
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

    /**
     * Rappeler l'enseignant: a sheet still waiting for him is notified again ("Honoraires calculés"), so he checks and
     * confirms it.
     */
    public TeacherPayment remind(UUID id) {
        TeacherPayment payment = payment(id);
        if (payment.getStatus() != TeacherPaymentStatus.PENDING) {
            throw new BusinessRuleException("teacherPayment.notPending", "This sheet is not waiting for the teacher.");
        }
        AcademicPeriodInfo period = payment.getAcademicPeriodId() == null ? null
                : parametrage.findAcademicPeriod(payment.getAcademicPeriodId()).orElse(null);
        events.publishEvent(new TeacherFeesReady(TenantContext.requireEstablishment(), payment.getId(),
                payment.getTeacherId(), period == null ? null : period.name(), payment.getTotalAmount().amount()));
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

    /**
     * The months a semester pays: September to February, or March to August. A semester is paid with the months it
     * ends in (a Semestre 1 ending in January pays September to February).
     */
    static LocalDate paidFrom(AcademicPeriodInfo period) {
        return TeacherFeeRules.semesterStart(period.endDate());
    }

    static LocalDate paidTo(AcademicPeriodInfo period) {
        return TeacherFeeRules.semesterEnd(period.endDate());
    }

    private AcademicPeriodInfo period(UUID periodId) {
        return parametrage.findAcademicPeriod(periodId)
                .orElseThrow(() -> new NotFoundException("AcademicPeriod", periodId));
    }

    /**
     * The teacher's paid work in the period not yet in a live sheet, from the months the direction approved (the
     * états de réalisation): work of a month not approved yet waits for its approval.
     */
    private List<TeacherPaymentLine> unpaid(TeacherPayTerms t, LocalDate from, LocalDate to,
            TeacherFeeCalculator.PeriodWork work) {
        Set<YearMonth> approved = calculator.approvedMonths(t.teacherId());
        return calculator.feeLines(t, from, to, work).stream()
                .filter(l -> approved.contains(YearMonth.from(l.getWorkDate())))
                .filter(l -> !lines.existsByKindAndSourceIdAndPayment_TeacherIdAndPayment_StatusNot(l.getKind(),
                        l.getSourceId(), t.teacherId(), TeacherPaymentStatus.CANCELLED))
                .toList();
    }

    private static TeacherPayment sheet(UUID teacherId, AcademicPeriodInfo period, List<TeacherPaymentLine> work) {
        TeacherPayment payment = new TeacherPayment();
        payment.setTeacherId(teacherId);
        if (period != null) {
            payment.setAcademicPeriodId(period.id());
            payment.setPeriodFrom(paidFrom(period));
            payment.setPeriodTo(paidTo(period));
        }
        payment.setStatus(TeacherPaymentStatus.CONFIRMED);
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
