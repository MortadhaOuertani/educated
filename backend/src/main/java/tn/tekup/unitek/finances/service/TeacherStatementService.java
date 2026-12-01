package tn.tekup.unitek.finances.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.assiduite.api.AttendanceDirectory;
import tn.tekup.unitek.assiduite.api.TeacherSessionFact;
import tn.tekup.unitek.emploidutemps.api.ScheduleDirectory;
import tn.tekup.unitek.emploidutemps.api.SessionInfo;
import tn.tekup.unitek.examens.api.InvigilationInfo;
import tn.tekup.unitek.finances.api.TeacherStatementAnswered;
import tn.tekup.unitek.finances.api.TeacherStatementChanged;
import tn.tekup.unitek.finances.domain.StatementItemKind;
import tn.tekup.unitek.finances.domain.TeacherFeeKind;
import tn.tekup.unitek.finances.domain.TeacherPayment;
import tn.tekup.unitek.finances.domain.TeacherPaymentLine;
import tn.tekup.unitek.finances.domain.TeacherPaymentLineRepository;
import tn.tekup.unitek.finances.domain.TeacherPaymentStatus;
import tn.tekup.unitek.finances.domain.TeacherStatement;
import tn.tekup.unitek.finances.domain.TeacherStatementItem;
import tn.tekup.unitek.finances.domain.TeacherStatementRepository;
import tn.tekup.unitek.finances.domain.TeacherStatementStatus;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.parametrage.api.SchoolClassInfo;
import tn.tekup.unitek.pedagogie.api.StudyPlanSubjectInfo;
import tn.tekup.unitek.pedagogie.api.TeacherPayTerms;
import tn.tekup.unitek.pedagogie.api.TeachingAssignmentInfo;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;
import tn.tekup.unitek.scolarite.api.StudentDirectory;
import tn.tekup.unitek.scolarite.api.StudentInfo;
import tn.tekup.unitek.shared.events.WorkSubmitted;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.tenant.TenantContext;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;
import tn.tekup.unitek.stages.api.InternshipDirectory;
import tn.tekup.unitek.stages.api.JuryDutyInfo;

/**
 * États de réalisation: what a teacher did in a month (sessions with their presence and attendance call,
 * invigilations, PFE students, juries) and what it is worth with his grade's prices. The teacher validates the month
 * or claims lines from his portal; the staff correct durations and send it back; the direction approves it. Only
 * approved months are paid in the semester sheets.
 */
@Service
@Transactional
public class TeacherStatementService {

    private static final Set<TeacherFeeKind> TEACHING = EnumSet.of(TeacherFeeKind.TEACHING_DAY,
            TeacherFeeKind.TEACHING_DAY_EXTRA, TeacherFeeKind.TEACHING_EVENING);
    private static final Set<TeacherFeeKind> INVIGILATION = EnumSet.of(TeacherFeeKind.INVIGILATION_DAY,
            TeacherFeeKind.INVIGILATION_EVENING);

    private final TeacherStatementRepository statements;
    private final TeacherPaymentLineRepository paymentLines;
    private final TeacherFeeCalculator calculator;
    private final TeachingDirectory teaching;
    private final ScheduleDirectory schedule;
    private final AttendanceDirectory attendance;
    private final InternshipDirectory internships;
    private final ParametrageDirectory parametrage;
    private final StudentDirectory students;
    private final CurrentUserProvider currentUserProvider;
    private final ApplicationEventPublisher events;

    public TeacherStatementService(TeacherStatementRepository statements, TeacherPaymentLineRepository paymentLines,
            TeacherFeeCalculator calculator, TeachingDirectory teaching, ScheduleDirectory schedule,
            AttendanceDirectory attendance, InternshipDirectory internships, ParametrageDirectory parametrage,
            StudentDirectory students, CurrentUserProvider currentUserProvider, ApplicationEventPublisher events) {
        this.statements = statements;
        this.paymentLines = paymentLines;
        this.calculator = calculator;
        this.teaching = teaching;
        this.schedule = schedule;
        this.attendance = attendance;
        this.internships = internships;
        this.parametrage = parametrage;
        this.students = students;
        this.currentUserProvider = currentUserProvider;
        this.events = events;
    }

    // ---- What a month holds ----

    /** One count and its amount (a row of the statement's summary). */
    public record Figure(int count, BigDecimal amount) {
    }

    /**
     * A session of the month: planned times, subject and class, the attendance call (real start and end), the
     * teacher's presence, the minutes counted (corrected by the staff or recorded) and the price applied.
     */
    public record SessionLine(UUID sessionId, LocalDate date, LocalTime startTime, LocalTime endTime, String subject,
            String classCode, LocalTime callOpenedAt, LocalTime callConfirmedAt, String presence, String absenceType,
            Integer recordedMinutes, Integer countedMinutes, boolean corrected, boolean hoursValidated,
            BigDecimal rate, String payNote, BigDecimal amount, String claimComment, boolean evening) {
    }

    /** An exam invigilation of the month. */
    public record InvigilationLine(UUID invigilationId, LocalDate date, LocalTime startTime, LocalTime endTime,
            String subject, Integer recordedMinutes, Integer countedMinutes, boolean corrected, BigDecimal rate,
            String payNote, BigDecimal amount, String claimComment) {
    }

    /** A PFE student whose internship was approved this month. */
    public record SupervisionLine(UUID internshipId, String title, String studentName, LocalDate startDate,
            LocalDate endDate, LocalDate approvedOn, BigDecimal rate, BigDecimal amount, String payNote) {
    }

    /** A jury seat at a defense this month (PRESIDENT, MEMBER or REPORTER). */
    public record DefenseLine(UUID defenseId, String title, LocalDate date, LocalTime startTime, String role,
            BigDecimal rate, BigDecimal amount, String payNote) {
    }

    /**
     * The whole état de réalisation of a teacher for a month. For a permanent teacher, {@code chargeHours} is his
     * grade's day hours per semester (his charge) and {@code chargeDone} the day hours taught in the semester by the
     * end of the month: his day sessions are included in his salary until the charge is reached.
     */
    public record Statement(UUID id, Long recordNumber, UUID teacherId, String teacherName, String employeeNumber,
            String gradeLabel, boolean permanent, LocalDate permanentSince, BigDecimal chargeHours, BigDecimal chargeDone,
            int year, int month,
            String status, String teacherComment,
            String directionComment, Instant teacherApprovedAt, Instant directionApprovedAt, Instant reminderSentAt,
            boolean inPaidSheet,
            int plannedSessions, int absences, int collectiveAbsences, BigDecimal countedHours,
            BigDecimal teachingAmount, int plannedInvigilations, BigDecimal invigilationHours,
            BigDecimal invigilationAmount, boolean meetingsTracked, Figure supervision, Figure juryMember,
            Figure juryPresident, Figure reporter, BigDecimal totalAmount, int claims, List<SessionLine> sessions,
            List<InvigilationLine> invigilations, List<SupervisionLine> supervisions, List<DefenseLine> defenses) {
    }

    /**
     * A teacher's month in short: its figures, its approvals and its payment. {@code payment} is PAID (last paid on
     * {@code paidAt}), IN_SHEET (in a semester sheet, still to pay) or null (in no sheet yet); {@code paidAmount} is
     * what the paid sheets gave for the month's work. {@code countedHours} are the validated teaching hours; the
     * month's invigilations, PFE students approved and jury seats are counted too.
     * <p>
     * For the columns of the back office: {@code paidHours} are the teaching hours paid (for a permanent teacher, those
     * beyond his charge and the evening ones), {@code invigilationHours} the hours watched; the internship amount is
     * split into the PFE students supervised and the jury seats (president, member, reporter) with their counts.
     * {@code claimComment} is what the teacher wrote when he claimed, {@code reminderSentAt} the reminder he has not
     * read yet.
     */
    public record StatementSummary(UUID teacherId, String teacherName, String employeeNumber, String gradeLabel,
            boolean permanent, int year, int month, String status, BigDecimal teachingAmount,
            BigDecimal invigilationAmount, BigDecimal internshipAmount, BigDecimal totalAmount, int plannedSessions,
            int claims, Instant teacherApprovedAt, Instant directionApprovedAt, String payment, Instant paidAt,
            BigDecimal paidAmount, BigDecimal countedHours, int invigilations, int pfeStudents, int juries,
            BigDecimal paidHours, BigDecimal invigilationHours, BigDecimal supervisionAmount,
            BigDecimal presidentAmount, BigDecimal memberAmount, BigDecimal reporterAmount, int presidents,
            int members, int reporters, String claimComment, Instant reminderSentAt) {
    }

    /** A teacher's month, to approve or remind several at once. */
    public record TeacherMonth(UUID teacherId, YearMonth month) {
    }

    /** What a batch did: the months handled and those skipped (not in the state the action needs). */
    public record BatchResult(int done, int skipped) {
    }

    /** Where a month's work stands in the semester sheets: PAID on a day, or IN_SHEET (still to pay). */
    private record PaymentState(String status, Instant paidAt, BigDecimal paidAmount) {
    }

    /** Every active teacher's month (the list of a month). */
    @Transactional(readOnly = true)
    public List<StatementSummary> month(YearMonth month) {
        Map<UUID, TeacherStatement> stored = new HashMap<>();
        statements.findAllByYearAndMonth(month.getYear(), month.getMonthValue())
                .forEach(s -> stored.put(s.getTeacherId(), s));
        Map<UUID, PaymentState> payments = paymentStates(paymentLines.findAllByPayment_StatusNotAndWorkDateBetween(
                TeacherPaymentStatus.CANCELLED, month.atDay(1), month.atEndOfMonth()), l -> l.getPayment().getTeacherId());
        TeacherFeeCalculator.PeriodWork work = calculator.periodWork(month.atDay(1), month.atEndOfMonth());
        return teaching.payTermsOfActiveTeachers().stream()
                .sorted(Comparator.comparing(TeacherPayTerms::fullName))
                .map(t -> summary(t, month, stored.get(t.teacherId()), work, payments.get(t.teacherId())))
                .toList();
    }

    /**
     * A teacher's months, newest first: every month he worked in or answered, from the start of the current academic
     * year (or of his first état, if older) to this month. Paid months and past semesters stay, as his history.
     */
    @Transactional(readOnly = true)
    public List<StatementSummary> history(UUID teacherId) {
        TeacherPayTerms t = teaching.payTermsOf(teacherId).orElseThrow(() -> new NotFoundException("Teacher", teacherId));
        Map<YearMonth, TeacherStatement> stored = new HashMap<>();
        statements.findAllByTeacherId(teacherId).forEach(s -> stored.put(s.yearMonth(), s));
        Map<YearMonth, PaymentState> payments = paymentStates(paymentLines
                .findAllByPayment_TeacherIdAndPayment_StatusNot(teacherId, TeacherPaymentStatus.CANCELLED),
                l -> YearMonth.from(l.getWorkDate()));
        YearMonth first = TeacherFeeRules.semesterFirstMonth(parametrage.currentAcademicYear()
                .map(y -> YearMonth.from(y.startDate())).orElse(YearMonth.now()));
        for (YearMonth m : stored.keySet()) {
            first = m.isBefore(first) ? m : first;
        }
        for (YearMonth m : payments.keySet()) {
            first = m.isBefore(first) ? m : first;
        }
        List<StatementSummary> months = new ArrayList<>();
        for (YearMonth m = YearMonth.now(); !m.isBefore(first); m = m.minusMonths(1)) {
            StatementSummary row = summary(t, m, stored.get(m), calculator.periodWork(m.atDay(1), m.atEndOfMonth()),
                    payments.get(m));
            if (row.plannedSessions() > 0 || row.totalAmount().signum() > 0 || stored.containsKey(m)) {
                months.add(row);
            }
        }
        return months;
    }

    private StatementSummary summary(TeacherPayTerms t, YearMonth month, TeacherStatement s,
            TeacherFeeCalculator.PeriodWork work, PaymentState payment) {
        List<TeacherPaymentLine> fees = calculator.feeLines(t, month.atDay(1), month.atEndOfMonth(), work);
        BigDecimal teachingAmount = sum(fees, TEACHING);
        BigDecimal invigilationAmount = sum(fees, INVIGILATION);
        BigDecimal internshipAmount = sum(fees, EnumSet.of(TeacherFeeKind.SUPERVISION, TeacherFeeKind.JURY,
                TeacherFeeKind.REPORTER));
        LocalDate from = month.atDay(1);
        LocalDate to = TeacherFeeRules.doneBy(month.atEndOfMonth(), LocalDate.now());
        BigDecimal hours = from.isAfter(to) ? BigDecimal.ZERO
                : attendance.validatedTeacherHours(t.teacherId(), from, to).stream()
                        .map(h -> h.hours() == null ? BigDecimal.ZERO : h.hours())
                        .reduce(BigDecimal.ZERO, BigDecimal::add);
        int invigilations = (int) work.invigilations().stream().filter(i -> t.teacherId().equals(i.teacherId()))
                .count();
        int pfeStudents = (int) internships.pfeSupervisionsOf(t.teacherId()).stream()
                .filter(p -> !p.approvedOn().isBefore(from) && !p.approvedOn().isAfter(month.atEndOfMonth())).count();
        List<JuryDutyInfo> seats = work.juryDuties().stream().filter(d -> t.teacherId().equals(d.teacherId()))
                .toList();
        int juries = seats.size();
        Map<UUID, String> seatRoles = new HashMap<>();
        seats.forEach(d -> seatRoles.put(d.defenseId(), d.role()));
        BigDecimal presidentAmount = fees.stream().filter(f -> f.getKind() == TeacherFeeKind.JURY
                && "PRESIDENT".equals(seatRoles.get(f.getSourceId()))).map(f -> f.getAmount().amount())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal memberAmount = sum(fees, EnumSet.of(TeacherFeeKind.JURY)).subtract(presidentAmount);
        BigDecimal paidHours = fees.stream().filter(f -> TEACHING.contains(f.getKind()))
                .map(TeacherPaymentLine::getQuantity).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal invigilationHours = hours(work.invigilations().stream()
                .filter(i -> t.teacherId().equals(i.teacherId()))
                .mapToInt(TeacherStatementService::invigilationMinutes).sum());
        return new StatementSummary(t.teacherId(), t.fullName(), t.employeeNumber(), t.gradeLabel(), t.permanent(),
                month.getYear(), month.getMonthValue(), status(s), teachingAmount, invigilationAmount,
                internshipAmount, teachingAmount.add(invigilationAmount).add(internshipAmount),
                schedule.sessionsOfTeacher(t.teacherId(), month.atDay(1), month.atEndOfMonth()).size(), claims(s),
                s == null ? null : s.getTeacherApprovedAt(), s == null ? null : s.getDirectionApprovedAt(),
                payment == null ? null : payment.status(), payment == null ? null : payment.paidAt(),
                payment == null ? BigDecimal.ZERO : payment.paidAmount(), hours, invigilations, pfeStudents, juries,
                paidHours, invigilationHours, sum(fees, EnumSet.of(TeacherFeeKind.SUPERVISION)), presidentAmount,
                memberAmount, sum(fees, EnumSet.of(TeacherFeeKind.REPORTER)),
                (int) seats.stream().filter(d -> "PRESIDENT".equals(d.role())).count(),
                (int) seats.stream().filter(d -> !"PRESIDENT".equals(d.role()) && !d.reporter()).count(),
                (int) seats.stream().filter(JuryDutyInfo::reporter).count(), claimText(s),
                s == null ? null : s.getReminderSentAt());
    }

    /** The minutes an invigilation lasts: its duration, else from its start to its end. */
    private static int invigilationMinutes(InvigilationInfo i) {
        if (i.durationMinutes() != null) {
            return i.durationMinutes();
        }
        return i.startTime() == null || i.endTime() == null ? 0
                : (int) java.time.Duration.between(i.startTime(), i.endTime()).toMinutes();
    }

    /** What the teacher wrote when he claimed: his comment on the month, else the first line he flagged. */
    private static String claimText(TeacherStatement s) {
        if (s == null || s.getStatus() != TeacherStatementStatus.CLAIMED) {
            return null;
        }
        if (s.getTeacherComment() != null && !s.getTeacherComment().isBlank()) {
            return s.getTeacherComment();
        }
        return s.getItems().stream().map(TeacherStatementItem::getClaimComment).filter(c -> c != null && !c.isBlank())
                .findFirst().orElse(null);
    }

    /** The payment of each month (or teacher) from the lines of the live sheets. */
    private static <K> Map<K, PaymentState> paymentStates(List<TeacherPaymentLine> lines,
            Function<TeacherPaymentLine, K> key) {
        Map<K, PaymentState> states = new HashMap<>();
        for (TeacherPaymentLine line : lines) {
            TeacherPayment p = line.getPayment();
            PaymentState state = p.getStatus() == TeacherPaymentStatus.PAID
                    ? new PaymentState("PAID", p.getPaidAt(), line.getAmount().amount())
                    : new PaymentState("IN_SHEET", null, BigDecimal.ZERO);
            states.merge(key.apply(line), state, TeacherStatementService::together);
        }
        return states;
    }

    /**
     * Two sheets holding work of the same month: work still to pay shows before paid work, the last payment day is
     * kept and the amounts paid add up.
     */
    private static PaymentState together(PaymentState a, PaymentState b) {
        String status = a.status().equals("IN_SHEET") || b.status().equals("IN_SHEET") ? "IN_SHEET" : "PAID";
        Instant paidAt = a.paidAt() == null || (b.paidAt() != null && b.paidAt().isAfter(a.paidAt())) ? b.paidAt()
                : a.paidAt();
        return new PaymentState(status, paidAt, a.paidAmount().add(b.paidAmount()));
    }

    @Transactional(readOnly = true)
    public Statement statement(UUID teacherId, YearMonth month) {
        TeacherPayTerms t = teaching.payTermsOf(teacherId).orElseThrow(() -> new NotFoundException("Teacher", teacherId));
        LocalDate from = month.atDay(1);
        LocalDate to = month.atEndOfMonth();
        Optional<TeacherStatement> stored = statements.findByTeacherIdAndYearAndMonth(teacherId, month.getYear(),
                month.getMonthValue());
        TeacherFeeCalculator.PeriodWork work = calculator.periodWork(from, to);
        List<TeacherPaymentLine> fees = calculator.feeLines(t, from, to, work);
        Map<UUID, TeacherPaymentLine> feeBySource = new HashMap<>();
        fees.forEach(f -> feeBySource.put(f.getTeacherAttendanceId() != null ? f.getTeacherAttendanceId()
                : f.getSourceId(), f));
        LocalTime eveningStart = work.eveningStart();
        // A permanent teacher's day hours counted towards his charge, session by session.
        Map<UUID, BigDecimal> charge = t.permanent() ? calculator.dayCharge(t, from, to, eveningStart) : Map.of();
        // His charge for the semester: less when he became permanent during it.
        BigDecimal chargeHours = t.permanent() ? calculator.chargeOf(t, from) : null;

        // Sessions: every session planned for him this month, with its presence and attendance call.
        List<SessionInfo> planned = schedule.sessionsOfTeacher(teacherId, from, to);
        Map<UUID, TeacherSessionFact> facts = attendance.sessionFacts(teacherId, from, to,
                planned.stream().map(SessionInfo::id).toList());
        Map<UUID, String> subjects = new HashMap<>();
        Map<UUID, String> classes = new HashMap<>();
        List<SessionLine> sessions = new ArrayList<>();
        int absences = 0;
        int collective = 0;
        int countedMinutes = 0;
        for (SessionInfo s : planned) {
            TeacherSessionFact fact = facts.get(s.id());
            TeacherStatementItem item = stored.flatMap(st -> st.item(StatementItemKind.TEACHING, s.id())).orElse(null);
            boolean absent = "TEACHER_ABSENT".equals(s.status()) || fact != null && "ABSENT".equals(fact.presence());
            boolean cancelled = "CANCELLED".equals(s.status());
            boolean everyoneAbsent = fact != null && fact.collectiveAbsence();
            absences += absent ? 1 : 0;
            collective += everyoneAbsent ? 1 : 0;
            Integer recorded = fact == null || fact.hours() == null || absent ? null : minutes(fact.hours());
            Integer corrected = item == null ? null : item.getCountedMinutes();
            boolean validated = fact != null && fact.validated();
            Integer counted = corrected != null ? corrected : validated ? recorded : null;
            countedMinutes += counted == null ? 0 : counted;
            TeacherPaymentLine fee = fact == null || fact.teacherAttendanceId() == null ? null
                    : feeBySource.get(fact.teacherAttendanceId());
            boolean evening = TeacherFeeRules.isEvening(s.startTime(), eveningStart);
            sessions.add(new SessionLine(s.id(), s.date(), s.startTime(), s.endTime(), subjectOf(s, subjects),
                    classOf(s.schoolClassId(), classes), time(fact == null ? null : fact.callOpenedAt()),
                    time(fact == null ? null : fact.callConfirmedAt()), presence(fact, absent),
                    absenceType(absent, cancelled, everyoneAbsent), recorded, counted, corrected != null, validated,
                    fee == null ? null : fee.getRate(), s.date().isAfter(LocalDate.now()) ? "À venir"
                            : sessionNote(fee, t, chargeHours, s.date(), evening, absent || cancelled,
                                    validated || corrected != null,
                                    counted, charge.get(s.id())),
                    fee == null ? null : fee.getAmount().amount(), item == null ? null : item.getClaimComment(),
                    evening));
        }

        // Invigilations of the month (published).
        List<InvigilationLine> invigilations = new ArrayList<>();
        int invigilationMinutes = 0;
        for (InvigilationInfo i : work.invigilations()) {
            if (!teacherId.equals(i.teacherId())) {
                continue;
            }
            TeacherStatementItem item = stored.flatMap(st -> st.item(StatementItemKind.INVIGILATION, i.id()))
                    .orElse(null);
            int recorded = minutes(TeacherFeeRules.examHours(i.durationMinutes(), i.startTime(), i.endTime()));
            Integer corrected = item == null ? null : item.getCountedMinutes();
            int counted = corrected != null ? corrected : recorded;
            invigilationMinutes += counted;
            TeacherPaymentLine fee = feeBySource.get(i.id());
            invigilations.add(new InvigilationLine(i.id(), i.date(), i.startTime(), i.endTime(),
                    i.studyPlanSubjectId() == null ? null : teaching.findStudyPlanSubject(i.studyPlanSubjectId())
                            .map(StudyPlanSubjectInfo::subjectName).orElse(null),
                    recorded, counted, corrected != null, fee == null ? null : fee.getRate(),
                    payNote(fee, t.permanentOn(i.date()), TeacherFeeRules.isEvening(i.startTime(), eveningStart), false,
                            true),
                    fee == null ? null : fee.getAmount().amount(), item == null ? null : item.getClaimComment()));
        }

        // PFE students approved this month, and jury seats at defenses this month.
        List<SupervisionLine> supervisions = internships.pfeSupervisionsOf(teacherId).stream()
                .filter(s -> !s.approvedOn().isBefore(from) && !s.approvedOn().isAfter(to))
                .map(s -> {
                    TeacherPaymentLine fee = feeBySource.get(s.internshipId());
                    return new SupervisionLine(s.internshipId(), s.title(),
                            students.findStudent(s.studentId()).map(StudentInfo::fullName).orElse(null),
                            s.startDate(), s.endDate(), s.approvedOn(), t.on(s.approvedOn()).supervisionRate(),
                            fee == null ? BigDecimal.ZERO : fee.getAmount().amount(),
                            fee == null ? "Compris dans les étudiants du grade"
                                    : t.permanent() && !t.permanentOn(s.approvedOn()) ? "Payé comme vacataire" : null);
                })
                .toList();
        List<DefenseLine> defenses = new ArrayList<>();
        for (JuryDutyInfo d : work.juryDuties()) {
            if (teacherId.equals(d.teacherId())) {
                TeacherPaymentLine fee = feeBySource.get(d.defenseId());
                defenses.add(new DefenseLine(d.defenseId(), d.title(), d.date(), d.startTime(), d.role(),
                        d.reporter() ? t.on(d.date()).reporterRate() : t.on(d.date()).juryRate(),
                        fee == null ? BigDecimal.ZERO : fee.getAmount().amount(),
                        fee == null ? "Jury de jour, compris dans le salaire"
                                : t.permanent() && !t.permanentOn(d.date()) ? "Payé comme vacataire" : null));
            }
        }

        BigDecimal teachingAmount = sum(fees, TEACHING);
        BigDecimal invigilationAmount = sum(fees, INVIGILATION);
        Figure supervision = new Figure(supervisions.size(), sum(fees, EnumSet.of(TeacherFeeKind.SUPERVISION)));
        Figure member = seats(defenses, "MEMBER");
        Figure president = seats(defenses, "PRESIDENT");
        Figure reporter = seats(defenses, "REPORTER");
        BigDecimal total = teachingAmount.add(invigilationAmount).add(supervision.amount()).add(member.amount())
                .add(president.amount()).add(reporter.amount());
        TeacherStatement s = stored.orElse(null);
        BigDecimal chargeDone = charge.values().stream().max(BigDecimal::compareTo).orElse(BigDecimal.ZERO);
        return new Statement(s == null ? null : s.getId(), s == null ? null : s.getRecordNumber(), teacherId,
                t.fullName(), t.employeeNumber(), t.gradeLabel(), t.permanent(), t.permanentSince(),
                chargeHours, chargeDone, month.getYear(), month.getMonthValue(), status(s), s == null ? null : s.getTeacherComment(),
                s == null ? null : s.getDirectionComment(), s == null ? null : s.getTeacherApprovedAt(),
                s == null ? null : s.getDirectionApprovedAt(), s == null ? null : s.getReminderSentAt(),
                inPaidSheet(teacherId, month), planned.size(), absences,
                collective, hours(countedMinutes), teachingAmount, invigilations.size(), hours(invigilationMinutes),
                invigilationAmount, false, supervision, member, president, reporter, total, claims(s), sessions,
                invigilations, supervisions, defenses);
    }

    // ---- The teacher's answers ----

    /** The teacher says the month is right. */
    public Statement teacherApprove(UUID teacherId, YearMonth month, String comment) {
        requireStarted(month);
        TeacherStatement s = open(teacherId, month);
        requireStatus(s, TeacherStatementStatus.OPEN, "statement.notOpen", "This month is not waiting for you.");
        s.getItems().forEach(i -> i.setClaimComment(null));
        s.setTeacherComment(blankToNull(comment));
        s.setStatus(TeacherStatementStatus.TEACHER_APPROVED);
        s.setTeacherApprovedAt(Instant.now());
        s.setReminderSentAt(null);
        answered(s, "VALIDATED");
        return statement(teacherId, month);
    }

    /** The teacher takes back his approval, as long as the direction has not approved the month. */
    public Statement teacherWithdraw(UUID teacherId, YearMonth month) {
        TeacherStatement s = open(teacherId, month);
        if (s.getStatus() == TeacherStatementStatus.APPROVED) {
            throw new BusinessRuleException("statement.approved", "The direction already approved this month.");
        }
        requireStatus(s, TeacherStatementStatus.TEACHER_APPROVED, "statement.notTeacherApproved",
                "You have not approved this month.");
        s.setStatus(TeacherStatementStatus.OPEN);
        s.setTeacherApprovedAt(null);
        answered(s, "WITHDRAWN");
        return statement(teacherId, month);
    }

    /** A line the teacher says is wrong: a session (TEACHING) or an invigilation, with what is wrong. */
    public record Claim(StatementItemKind kind, UUID sourceId, String comment) {
    }

    /**
     * The teacher flags lines, or describes a problem on the whole month in his comment (a missing jury, a wrong
     * total...); the staff fix them and send the month back to him.
     */
    public Statement teacherClaim(UUID teacherId, YearMonth month, List<Claim> claims, String comment) {
        TeacherStatement s = open(teacherId, month);
        requireStatus(s, TeacherStatementStatus.OPEN, "statement.notOpen", "This month is not waiting for you.");
        if (claims.isEmpty() && (comment == null || comment.isBlank())) {
            throw new BusinessRuleException("statement.claimEmpty", "Flag a line or describe the problem.");
        }
        if (claims.stream().anyMatch(c -> c.comment() == null || c.comment().isBlank())) {
            throw new BusinessRuleException("statement.claimComment", "Say what is wrong on each flagged line.");
        }
        for (Claim c : claims) {
            s.itemFor(c.kind(), c.sourceId()).setClaimComment(c.comment().trim());
        }
        s.setTeacherComment(blankToNull(comment));
        s.setStatus(TeacherStatementStatus.CLAIMED);
        s.setReminderSentAt(null);
        answered(s, "CLAIMED");
        return statement(teacherId, month);
    }

    // ---- The staff's actions ----

    /** Corrects the minutes counted for a session or an invigilation (null puts back the recorded duration). */
    public Statement correct(UUID teacherId, YearMonth month, StatementItemKind kind, UUID sourceId, Integer minutes) {
        TeacherStatement s = open(teacherId, month);
        if (s.getStatus() == TeacherStatementStatus.APPROVED) {
            throw new BusinessRuleException("statement.approved", "Disapprove the month before changing it.");
        }
        if (minutes != null && (minutes < 0 || minutes > 24 * 60)) {
            throw new BusinessRuleException("statement.minutes", "The duration must be between 0 and 1440 minutes.");
        }
        s.itemFor(kind, sourceId).setCountedMinutes(minutes);
        return statement(teacherId, month);
    }

    public Statement comment(UUID teacherId, YearMonth month, String directionComment) {
        open(teacherId, month).setDirectionComment(blankToNull(directionComment));
        return statement(teacherId, month);
    }

    /** Re-notifier l'enseignant: reminds the teacher that his month waits for his approval. */
    public Statement remind(UUID teacherId, YearMonth month) {
        requireStarted(month);
        TeacherStatement s = open(teacherId, month);
        requireStatus(s, TeacherStatementStatus.OPEN, "statement.notOpen", "This month is not waiting for the teacher.");
        if (s.getReminderSentAt() != null) {
            throw new BusinessRuleException("statement.reminderPending",
                    "The teacher has not read the last reminder yet.");
        }
        s.setReminderSentAt(Instant.now());
        statements.flush();
        events.publishEvent(new TeacherStatementChanged(TenantContext.requireEstablishment(), s.getId(), teacherId,
                s.getYear(), s.getMonth(), "REMINDER"));
        return statement(teacherId, month);
    }

    /**
     * The teacher read a notification about his month: the staff may remind him again. The back office is told live,
     * so "Notifié le … · pas encore lu" turns back into "Re-notifier l'enseignant" without reloading.
     */
    @org.springframework.context.event.EventListener
    public void on(tn.tekup.unitek.shared.events.NotificationSeen e) {
        if ("TeacherStatement".equals(e.targetType())) {
            statements.findById(e.targetId()).filter(s -> s.getReminderSentAt() != null).ifPresent(s -> {
                s.setReminderSentAt(null);
                events.publishEvent(new WorkSubmitted(TenantContext.requireEstablishment(), "TeacherStatementRead",
                        s.getId()));
            });
        }
    }

    /** Renvoyer à l'enseignant: after fixing a claim, the teacher checks the month again. */
    public Statement reopen(UUID teacherId, YearMonth month) {
        TeacherStatement s = open(teacherId, month);
        if (s.getStatus() == TeacherStatementStatus.APPROVED) {
            throw new BusinessRuleException("statement.approved", "Disapprove the month before sending it back.");
        }
        s.getItems().forEach(i -> i.setClaimComment(null));
        s.setStatus(TeacherStatementStatus.OPEN);
        s.setTeacherApprovedAt(null);
        changed(s);
        return statement(teacherId, month);
    }

    /**
     * Valider pour l'enseignant: the Super Admin validates a month in the teacher's place (a teacher without an
     * account, for example). Nobody else may.
     */
    public Statement teacherApproveFor(UUID teacherId, YearMonth month) {
        if (!currentUserProvider.require().administrative()) {
            throw new BusinessRuleException("statement.superAdminOnly",
                    "Only a Super Admin can validate a month for the teacher.");
        }
        requireStarted(month);
        TeacherStatement s = open(teacherId, month);
        requireStatus(s, TeacherStatementStatus.OPEN, "statement.notOpen", "This month is not waiting for the teacher.");
        s.setStatus(TeacherStatementStatus.TEACHER_APPROVED);
        s.setTeacherApprovedAt(Instant.now());
        s.setReminderSentAt(null);
        changed(s, "VALIDATED_FOR_YOU");
        return statement(teacherId, month);
    }

    /**
     * Désapprouver pour l'enseignant: the Super Admin takes back the teacher's approval; the month waits for the
     * teacher again. Not while the direction approval stands (disapprove that first).
     */
    public Statement teacherDisapproveFor(UUID teacherId, YearMonth month) {
        if (!currentUserProvider.require().administrative()) {
            throw new BusinessRuleException("statement.superAdminOnly",
                    "Only a Super Admin can take back the teacher's approval.");
        }
        TeacherStatement s = open(teacherId, month);
        if (s.getStatus() == TeacherStatementStatus.APPROVED) {
            throw new BusinessRuleException("statement.approved", "Disapprove the month for the direction first.");
        }
        requireStatus(s, TeacherStatementStatus.TEACHER_APPROVED, "statement.notTeacherApproved",
                "The teacher has not approved this month.");
        s.setStatus(TeacherStatementStatus.OPEN);
        s.setTeacherApprovedAt(null);
        changed(s, "WITHDRAWN_FOR_YOU");
        return statement(teacherId, month);
    }

    /**
     * Approuver (direction): the month can be paid. Always after the teacher validated it (himself, or the Super Admin
     * for him); never with open claims.
     */
    public Statement approve(UUID teacherId, YearMonth month) {
        TeacherStatement s = open(teacherId, month);
        if (s.getStatus() == TeacherStatementStatus.CLAIMED) {
            throw new BusinessRuleException("statement.claimed", "Fix the teacher's claims and send the month back first.");
        }
        if (s.getStatus() == TeacherStatementStatus.APPROVED) {
            throw new BusinessRuleException("statement.approved", "This month is already approved.");
        }
        if (s.getStatus() != TeacherStatementStatus.TEACHER_APPROVED) {
            throw new BusinessRuleException("statement.teacherFirst",
                    "Wait for the teacher to validate this month before approving it.");
        }
        s.setStatus(TeacherStatementStatus.APPROVED);
        s.setDirectionApprovedAt(Instant.now());
        s.setDirectionApprovedByUserId(currentUserProvider.require().userId());
        changed(s);
        return statement(teacherId, month);
    }

    /**
     * Approuver several months at once (a whole month, or the months ticked in the list): those the teacher validated
     * are approved; the others (open, claimed, already approved) are skipped and counted.
     */
    public BatchResult approveAll(List<TeacherMonth> months) {
        UUID userId = currentUserProvider.require().userId();
        int done = 0;
        for (TeacherMonth m : months.stream().distinct().toList()) {
            Optional<TeacherStatement> stored = statements.findByTeacherIdAndYearAndMonth(m.teacherId(),
                    m.month().getYear(), m.month().getMonthValue());
            if (stored.isPresent() && stored.get().getStatus() == TeacherStatementStatus.TEACHER_APPROVED) {
                TeacherStatement s = stored.get();
                s.setStatus(TeacherStatementStatus.APPROVED);
                s.setDirectionApprovedAt(Instant.now());
                s.setDirectionApprovedByUserId(userId);
                changed(s);
                done++;
            }
        }
        return new BatchResult(done, months.size() - done);
    }

    /**
     * Rappeler several teachers at once: each month that has started, waits for its teacher and has no unread
     * reminder gets one; the others are skipped and counted.
     */
    public BatchResult remindAll(List<TeacherMonth> months) {
        int done = 0;
        for (TeacherMonth m : months.stream().distinct().toList()) {
            if (!TeacherFeeRules.hasStarted(m.month(), LocalDate.now())) {
                continue;
            }
            TeacherStatement s = open(m.teacherId(), m.month());
            if (s.getStatus() == TeacherStatementStatus.OPEN && s.getReminderSentAt() == null) {
                s.setReminderSentAt(Instant.now());
                statements.flush();
                events.publishEvent(new TeacherStatementChanged(TenantContext.requireEstablishment(), s.getId(),
                        m.teacherId(), s.getYear(), s.getMonth(), "REMINDER"));
                done++;
            }
        }
        return new BatchResult(done, months.size() - done);
    }

    /** Désapprouver: the month goes back to validated by the teacher, unless it is already in a semester sheet. */
    public Statement disapprove(UUID teacherId, YearMonth month) {
        TeacherStatement s = open(teacherId, month);
        requireStatus(s, TeacherStatementStatus.APPROVED, "statement.notApproved", "This month is not approved.");
        if (inPaidSheet(teacherId, month)) {
            throw new BusinessRuleException("statement.inSheet",
                    "This month is in a semester fee sheet: cancel the sheet first.");
        }
        s.setStatus(s.getTeacherApprovedAt() == null ? TeacherStatementStatus.OPEN
                : TeacherStatementStatus.TEACHER_APPROVED);
        s.setDirectionApprovedAt(null);
        s.setDirectionApprovedByUserId(null);
        changed(s, "DISAPPROVED");
        return statement(teacherId, month);
    }

    // ---- Helpers ----

    /** The stored statement of the month, created when first needed. */
    private TeacherStatement open(UUID teacherId, YearMonth month) {
        teaching.payTermsOf(teacherId).orElseThrow(() -> new NotFoundException("Teacher", teacherId));
        return statements.findByTeacherIdAndYearAndMonth(teacherId, month.getYear(), month.getMonthValue())
                .orElseGet(() -> statements.save(new TeacherStatement(teacherId, month)));
    }

    private boolean inPaidSheet(UUID teacherId, YearMonth month) {
        return paymentLines.existsByPayment_TeacherIdAndPayment_StatusNotAndWorkDateBetween(teacherId,
                TeacherPaymentStatus.CANCELLED, month.atDay(1), month.atEndOfMonth());
    }

    private void changed(TeacherStatement s) {
        changed(s, s.getStatus().name());
    }

    /** Tells the teacher what the direction did with his month. */
    private void changed(TeacherStatement s, String what) {
        statements.flush();
        events.publishEvent(new TeacherStatementChanged(TenantContext.requireEstablishment(), s.getId(),
                s.getTeacherId(), s.getYear(), s.getMonth(), what));
    }

    /** Tells the staff (live, and with a notification) that the teacher answered about his month. */
    private void answered(TeacherStatement s, String answer) {
        statements.flush();
        String name = teaching.payTermsOf(s.getTeacherId()).map(TeacherPayTerms::fullName).orElse("Un enseignant");
        events.publishEvent(new WorkSubmitted(TenantContext.requireEstablishment(), "TeacherStatement", s.getId()));
        events.publishEvent(new TeacherStatementAnswered(TenantContext.requireEstablishment(), s.getId(),
                s.getTeacherId(), name, s.getYear(), s.getMonth(), answer, claims(s)));
    }

    /** Nobody validates, approves or is reminded about a month that has not started yet. */
    private static void requireStarted(YearMonth month) {
        if (!TeacherFeeRules.hasStarted(month, LocalDate.now())) {
            throw new BusinessRuleException("statement.notStarted", "This month has not started yet.");
        }
    }

    private static void requireStatus(TeacherStatement s, TeacherStatementStatus wanted, String code, String message) {
        if (s.getStatus() != wanted) {
            throw new BusinessRuleException(code, message);
        }
    }

    private static String status(TeacherStatement s) {
        return (s == null ? TeacherStatementStatus.OPEN : s.getStatus()).name();
    }

    private static int claims(TeacherStatement s) {
        return s == null ? 0 : (int) s.getItems().stream().filter(i -> i.getClaimComment() != null).count();
    }

    private String subjectOf(SessionInfo s, Map<UUID, String> cache) {
        if (s.teachingAssignmentId() == null) {
            return null;
        }
        return cache.computeIfAbsent(s.teachingAssignmentId(), id -> teaching.findAssignment(id)
                .map(TeachingAssignmentInfo::subjectName).orElse(null));
    }

    private String classOf(UUID classId, Map<UUID, String> cache) {
        if (classId == null) {
            return null;
        }
        return cache.computeIfAbsent(classId, id -> parametrage.findSchoolClass(id).map(SchoolClassInfo::code)
                .orElse(null));
    }

    private static String presence(TeacherSessionFact fact, boolean absent) {
        if (absent) {
            return "ABSENT";
        }
        return fact == null ? null : fact.presence();
    }

    private static String absenceType(boolean absent, boolean cancelled, boolean everyoneAbsent) {
        if (cancelled) {
            return "Séance annulée";
        }
        if (absent) {
            return "Absence de l'enseignant";
        }
        return everyoneAbsent ? "Absence collective" : null;
    }

    /** Why a line has no price: included in the salary, not validated yet, or absent. */
    /**
     * What a session's price column says when it shows no amount, or what an amount is for. A permanent teacher's day
     * session is included in his charge (his grade's hours per semester, in his salary) until the charge is reached;
     * the hours beyond it are paid as heures supplémentaires. A session before his permanent contract started was
     * taught as a vacataire, and paid as one.
     */
    private static String sessionNote(TeacherPaymentLine fee, TeacherPayTerms t, BigDecimal charge, LocalDate day,
            boolean evening, boolean absent, boolean counted, Integer countedMinutes, BigDecimal chargeAfter) {
        boolean permanent = t.permanentOn(day);
        if (t.permanent() && !permanent && fee != null && fee.getKind() == TeacherFeeKind.TEACHING_DAY) {
            return "Payé comme vacataire (avant le contrat du " + t.permanentSince()
                    .format(java.time.format.DateTimeFormatter.ofPattern("d MMM", java.util.Locale.FRENCH)) + ")";
        }
        if (fee != null && fee.getKind() == TeacherFeeKind.TEACHING_DAY_EXTRA) {
            boolean whole = countedMinutes != null && fee.getQuantity().compareTo(hours(countedMinutes)) >= 0;
            return whole ? "Heure supplémentaire : au-delà de votre charge de " + hoursText(charge)
                    : hoursText(fee.getQuantity()) + " au-delà de votre charge de " + hoursText(charge)
                            + ", le reste inclus";
        }
        if (fee == null && !absent && counted && permanent && !evening && charge != null && chargeAfter != null) {
            return "Inclus dans votre charge (" + hoursText(chargeAfter) + " / " + hoursText(charge) + ")";
        }
        return payNote(fee, permanent, evening, absent, counted);
    }

    /** "121 h" or "1 h 30". */
    private static String hoursText(BigDecimal hours) {
        int minutes = hours.multiply(BigDecimal.valueOf(60)).setScale(0, RoundingMode.HALF_UP).intValue();
        return minutes % 60 == 0 ? minutes / 60 + " h" : minutes / 60 + " h " + String.format("%02d", minutes % 60);
    }

    private static String payNote(TeacherPaymentLine fee, boolean permanent, boolean evening, boolean absent,
            boolean counted) {
        if (fee != null) {
            return fee.getKind() == TeacherFeeKind.TEACHING_DAY_EXTRA ? "Heure supplémentaire" : null;
        }
        if (absent) {
            return null;
        }
        if (!counted) {
            return "Heures pas encore validées";
        }
        return permanent && !evening ? "Compris dans le salaire" : null;
    }

    private static Figure seats(List<DefenseLine> defenses, String role) {
        List<DefenseLine> of = defenses.stream().filter(d -> role.equals(d.role())).toList();
        return new Figure(of.size(), of.stream().map(DefenseLine::amount).reduce(BigDecimal.ZERO, BigDecimal::add));
    }

    private static BigDecimal sum(List<TeacherPaymentLine> fees, Set<TeacherFeeKind> kinds) {
        return fees.stream().filter(f -> kinds.contains(f.getKind())).map(f -> f.getAmount().amount())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static int minutes(BigDecimal hours) {
        return hours.multiply(BigDecimal.valueOf(60)).setScale(0, RoundingMode.HALF_UP).intValue();
    }

    private static BigDecimal hours(int minutes) {
        return BigDecimal.valueOf(minutes).divide(BigDecimal.valueOf(60), 2, RoundingMode.HALF_UP);
    }

    private static LocalTime time(Instant at) {
        return at == null ? null : LocalTime.ofInstant(at, ZoneId.systemDefault()).withSecond(0).withNano(0);
    }

    private static String blankToNull(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }
}
