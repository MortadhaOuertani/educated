package tn.tekup.unitek.finances.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.assiduite.api.AttendanceDirectory;
import tn.tekup.unitek.assiduite.api.TeacherHoursInfo;
import tn.tekup.unitek.emploidutemps.api.ScheduleDirectory;
import tn.tekup.unitek.emploidutemps.api.SessionInfo;
import tn.tekup.unitek.examens.api.ExamDirectory;
import tn.tekup.unitek.examens.api.InvigilationInfo;
import tn.tekup.unitek.finances.domain.StatementItemKind;
import tn.tekup.unitek.finances.domain.TeacherFeeKind;
import tn.tekup.unitek.finances.domain.TeacherPaymentLine;
import tn.tekup.unitek.finances.domain.TeacherStatement;
import tn.tekup.unitek.finances.domain.TeacherStatementItem;
import tn.tekup.unitek.finances.domain.TeacherStatementRepository;
import tn.tekup.unitek.finances.domain.TeacherStatementStatus;
import tn.tekup.unitek.parametrage.api.AcademicPeriodInfo;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.pedagogie.api.TeacherPayTerms;
import tn.tekup.unitek.shared.domain.Money;
import tn.tekup.unitek.stages.api.InternshipDirectory;
import tn.tekup.unitek.stages.api.JuryDutyInfo;

/**
 * Turns a teacher's work into fee lines with his grade's prices (see {@link TeacherFeeRules} for who is paid for
 * what). Used by the monthly statements (états de réalisation) and the semester sheets. Durations corrected by the
 * staff on a statement replace the recorded ones.
 */
@Component
@Transactional(readOnly = true)
public class TeacherFeeCalculator {

    private final AttendanceDirectory attendance;
    private final ScheduleDirectory schedule;
    private final ExamDirectory exams;
    private final InternshipDirectory internships;
    private final TeacherStatementRepository statements;
    private final ParametrageDirectory parametrage;

    TeacherFeeCalculator(AttendanceDirectory attendance, ScheduleDirectory schedule, ExamDirectory exams,
            InternshipDirectory internships, TeacherStatementRepository statements, ParametrageDirectory parametrage) {
        this.attendance = attendance;
        this.schedule = schedule;
        this.exams = exams;
        this.internships = internships;
        this.statements = statements;
        this.parametrage = parametrage;
    }

    /**
     * The PFE students a permanent teacher supervises without extra pay in an academic year: his grade's number,
     * prorated by the weeks left in the year when he became permanent during it.
     */
    public int includedStudents(TeacherPayTerms t, UUID academicYearId) {
        var year = academicYearId == null || t.permanentSince() == null ? null
                : parametrage.findAcademicYear(academicYearId).orElse(null);
        return TeacherFeeRules.includedStudents(t.studentsToSupervise(), t.permanentSince(),
                year == null ? null : year.startDate(), year == null ? null : year.endDate());
    }

    /**
     * A permanent teacher's charge for the pay semester holding a day: his grade's hours, prorated by the weeks left
     * in the semester's teaching weeks when he became permanent during it (a vacataire before). Null without a number.
     */
    public BigDecimal chargeOf(TeacherPayTerms t, LocalDate day) {
        if (t.semesterHours() == null) {
            return null;
        }
        if (t.permanentSince() == null) {
            return BigDecimal.valueOf(t.semesterHours());
        }
        LocalDate payStart = TeacherFeeRules.semesterStart(day);
        AcademicPeriodInfo taught = parametrage.allPeriods().stream()
                .filter(p -> TeacherPaymentService.paidFrom(p).equals(payStart)).findFirst().orElse(null);
        LocalDate start = taught == null ? payStart : taught.startDate();
        LocalDate end = taught == null ? TeacherFeeRules.semesterEnd(day) : taught.endDate();
        return TeacherFeeRules.charge(t.semesterHours(), t.permanentSince(), start, end);
    }

    /** The work of all teachers in a period that is not read per teacher: invigilations and jury seats. */
    public record PeriodWork(LocalTime eveningStart, List<InvigilationInfo> invigilations,
            List<JuryDutyInfo> juryDuties) {
    }

    /** Invigilations and jury seats already done in the period (planned ones are paid once they happen). */
    public PeriodWork periodWork(LocalDate from, LocalDate to) {
        LocalDate until = TeacherFeeRules.doneBy(to, LocalDate.now());
        return new PeriodWork(schedule.eveningStart(), exams.invigilationsBetween(from, until),
                internships.juryDutiesBetween(from, until));
    }

    public LocalTime eveningStart() {
        return schedule.eveningStart();
    }

    /** The months of this teacher the direction approved: only their work is paid. */
    public Set<YearMonth> approvedMonths(UUID teacherId) {
        return statements.findAllByTeacherId(teacherId).stream()
                .filter(s -> s.getStatus() == TeacherStatementStatus.APPROVED).map(TeacherStatement::yearMonth)
                .collect(Collectors.toSet());
    }

    /**
     * Hours taught and validated, from the start of the pay semester: their hours (corrected or recorded), whether
     * they are evening work, and the day hours taught in the semester before them that count towards a permanent
     * teacher's charge (those from {@code chargeFrom}, the start of his contract, when he was a vacataire before).
     */
    private record Taught(TeacherHoursInfo hours, BigDecimal taught, boolean evening, BigDecimal dayHoursBefore) {
    }

    private List<Taught> taught(UUID teacherId, LocalDate from, LocalDate to, LocalTime eveningStart,
            Map<UUID, Integer> correctedSessions, LocalDate chargeFrom) {
        List<TeacherHoursInfo> hours = new ArrayList<>(
                attendance.validatedTeacherHours(teacherId, TeacherFeeRules.semesterStart(from), to));
        hours.sort(Comparator.comparing(TeacherHoursInfo::date));
        Map<UUID, SessionInfo> sessions = schedule.findSessions(hours.stream().map(TeacherHoursInfo::sessionId)
                .filter(Objects::nonNull).toList()).stream().collect(Collectors.toMap(SessionInfo::id, Function.identity()));
        List<Taught> result = new ArrayList<>();
        BigDecimal dayHoursDone = BigDecimal.ZERO;
        for (TeacherHoursInfo h : hours) {
            SessionInfo session = sessions.get(h.sessionId());
            boolean evening = session != null && TeacherFeeRules.isEvening(session.startTime(), eveningStart);
            BigDecimal taught = hoursOf(correctedSessions, h.sessionId(), h.hours());
            result.add(new Taught(h, taught, evening, dayHoursDone));
            if (!evening && (chargeFrom == null || !h.date().isBefore(chargeFrom))) {
                dayHoursDone = dayHoursDone.add(taught);
            }
        }
        return result;
    }

    /**
     * A permanent teacher's day hours counted towards his grade's hours per semester (his charge), by session: the
     * total taught in the pay semester once that session is done. Up to {@code to}. Sessions from before his
     * permanent contract (taught as a vacataire) are not counted.
     */
    public Map<UUID, BigDecimal> dayCharge(TeacherPayTerms t, LocalDate from, LocalDate to, LocalTime eveningStart) {
        Map<UUID, BigDecimal> charge = new HashMap<>();
        for (Taught x : taught(t.teacherId(), from, TeacherFeeRules.doneBy(to, LocalDate.now()), eveningStart,
                correctedMinutes(t.teacherId()).get(StatementItemKind.TEACHING), t.permanentSince())) {
            if (!x.evening() && x.hours().sessionId() != null && t.permanentOn(x.hours().date())) {
                charge.put(x.hours().sessionId(), x.dayHoursBefore().add(x.taught()));
            }
        }
        return charge;
    }

    /**
     * All the teacher's paid work in the period, as fee lines (not saved). A vacataire who became permanent is paid
     * as a vacataire for the work done before the Monday his contract started, as a permanent teacher from it.
     */
    public List<TeacherPaymentLine> feeLines(TeacherPayTerms t, LocalDate from, LocalDate end, PeriodWork work) {
        LocalDate to = TeacherFeeRules.doneBy(end, LocalDate.now());
        List<TeacherPaymentLine> result = new ArrayList<>();
        Map<StatementItemKind, Map<UUID, Integer>> corrected = correctedMinutes(t.teacherId());
        BigDecimal charge = chargeOf(t, from);

        // Hours taught: read from the start of the semester, so a permanent teacher's day hours count towards his
        // grade's hours per semester before any extra day hour is paid.
        for (Taught x : taught(t.teacherId(), from, to, work.eveningStart(), corrected.get(StatementItemKind.TEACHING),
                t.permanentSince())) {
            TeacherHoursInfo h = x.hours();
            boolean permanent = t.permanentOn(h.date());
            boolean evening = x.evening();
            boolean inPeriod = !h.date().isBefore(from);
            BigDecimal taught = x.taught();
            TeacherPaymentLine line = null;
            if (evening || !permanent) {
                line = line(evening ? TeacherFeeKind.TEACHING_EVENING : TeacherFeeKind.TEACHING_DAY, h.id(), h.date(),
                        taught, evening ? t.on(h.date()).eveningRate() : t.on(h.date()).dayRate(),
                        evening ? "Enseignement du soir" : "Enseignement du jour");
            } else {
                BigDecimal extra = TeacherFeeRules.extraDayHours(x.dayHoursBefore(), taught, charge);
                if (extra.signum() > 0) {
                    line = line(TeacherFeeKind.TEACHING_DAY_EXTRA, h.id(), h.date(), extra, t.dayRate(),
                            "Heure supplémentaire du jour (au-delà de " + TeacherFeeRules.hoursText(charge) + ")");
                }
            }
            if (line != null && inPeriod && line.getQuantity().signum() > 0) {
                line.setTeacherAttendanceId(h.id());
                result.add(line);
            }
        }

        for (InvigilationInfo i : work.invigilations()) {
            boolean evening = TeacherFeeRules.isEvening(i.startTime(), work.eveningStart());
            if (t.teacherId().equals(i.teacherId()) && TeacherFeeRules.paysWork(t.permanentOn(i.date()), evening)) {
                BigDecimal watched = hoursOf(corrected.get(StatementItemKind.INVIGILATION), i.id(),
                        TeacherFeeRules.examHours(i.durationMinutes(), i.startTime(), i.endTime()));
                if (watched.signum() > 0) {
                    result.add(line(evening ? TeacherFeeKind.INVIGILATION_EVENING : TeacherFeeKind.INVIGILATION_DAY,
                            i.id(), i.date(), watched,
                            evening ? t.on(i.date()).eveningInvigilationRate() : t.on(i.date()).invigilationRate(),
                            evening ? "Surveillance du soir" : "Surveillance du jour"));
                }
            }
        }

        // PFE students: ranked in the order their internships were approved, within each academic year. Only those
        // approved while he is permanent count towards the students his grade includes.
        Map<UUID, Integer> rankInYear = new HashMap<>();
        Map<UUID, Integer> includedRank = new HashMap<>();
        for (var s : internships.pfeSupervisionsOf(t.teacherId())) {
            UUID year = s.academicYearId() == null ? t.teacherId() : s.academicYearId();
            int rank = rankInYear.merge(year, 1, Integer::sum);
            boolean permanent = t.permanentOn(s.approvedOn());
            int ranked = permanent ? includedRank.merge(year, 1, Integer::sum) : rank;
            boolean inPeriod = !s.approvedOn().isBefore(from) && !s.approvedOn().isAfter(to);
            if (inPeriod && TeacherFeeRules.paysSupervision(permanent, ranked,
                    includedStudents(t, s.academicYearId()))) {
                result.add(line(TeacherFeeKind.SUPERVISION, s.internshipId(), s.approvedOn(), BigDecimal.ONE,
                        t.on(s.approvedOn()).supervisionRate(),
                        "Encadrement PFE (étudiant n° " + rank + ") : " + s.title()));
            }
        }

        for (var d : work.juryDuties()) {
            boolean evening = TeacherFeeRules.isEvening(d.startTime(), work.eveningStart());
            if (t.teacherId().equals(d.teacherId()) && TeacherFeeRules.paysWork(t.permanentOn(d.date()), evening)) {
                result.add(line(d.reporter() ? TeacherFeeKind.REPORTER : TeacherFeeKind.JURY, d.defenseId(), d.date(),
                        BigDecimal.ONE, d.reporter() ? t.on(d.date()).reporterRate() : t.on(d.date()).juryRate(),
                        (d.reporter() ? "Rapporteur PFE : " : "Jury PFE : ") + d.title()));
            }
        }

        return result;
    }

    /** The durations the staff corrected on this teacher's statements, in minutes, by kind and work id. */
    public Map<StatementItemKind, Map<UUID, Integer>> correctedMinutes(UUID teacherId) {
        Map<StatementItemKind, Map<UUID, Integer>> corrected = new HashMap<>();
        for (TeacherStatement s : statements.findAllByTeacherId(teacherId)) {
            for (TeacherStatementItem item : s.getItems()) {
                if (item.getCountedMinutes() != null) {
                    corrected.computeIfAbsent(item.getSourceKind(), k -> new HashMap<>())
                            .put(item.getSourceId(), item.getCountedMinutes());
                }
            }
        }
        return corrected;
    }

    private static BigDecimal hoursOf(Map<UUID, Integer> corrected, UUID sourceId, BigDecimal recorded) {
        Integer minutes = corrected == null || sourceId == null ? null : corrected.get(sourceId);
        return minutes == null ? recorded
                : BigDecimal.valueOf(minutes).divide(BigDecimal.valueOf(60), 2, RoundingMode.HALF_UP);
    }

    static TeacherPaymentLine line(TeacherFeeKind kind, UUID sourceId, LocalDate date, BigDecimal quantity,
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
}
