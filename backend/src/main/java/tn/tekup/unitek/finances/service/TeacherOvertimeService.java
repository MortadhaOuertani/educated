package tn.tekup.unitek.finances.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.assiduite.api.AttendanceDirectory;
import tn.tekup.unitek.assiduite.api.TeacherHoursInfo;
import tn.tekup.unitek.emploidutemps.api.ScheduleDirectory;
import tn.tekup.unitek.emploidutemps.api.SessionInfo;
import tn.tekup.unitek.finances.domain.StatementItemKind;
import tn.tekup.unitek.parametrage.api.AcademicPeriodInfo;
import tn.tekup.unitek.parametrage.api.AcademicYearInfo;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.pedagogie.api.TeacherPayTerms;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;
import tn.tekup.unitek.shared.web.NotFoundException;
import tn.tekup.unitek.stages.api.InternshipDirectory;

/**
 * Heures supplémentaires: for each semester of the current year, the hours a teacher taught (validated, with the
 * staff's corrections) against the hours due, by day and in the evening, and his PFE students against the number
 * due. A permanent teacher owes his grade's hours per semester and students; a vacataire owes none, so all his work
 * is extra. A shortfall shows as negative hours and is not deducted: its amount is 0.
 */
@Service
@Transactional(readOnly = true)
public class TeacherOvertimeService {

    private final TeachingDirectory teaching;
    private final AttendanceDirectory attendance;
    private final ScheduleDirectory schedule;
    private final ParametrageDirectory parametrage;
    private final InternshipDirectory internships;
    private final TeacherFeeCalculator calculator;

    public TeacherOvertimeService(TeachingDirectory teaching, AttendanceDirectory attendance, ScheduleDirectory schedule,
            ParametrageDirectory parametrage, InternshipDirectory internships, TeacherFeeCalculator calculator) {
        this.teaching = teaching;
        this.attendance = attendance;
        this.schedule = schedule;
        this.parametrage = parametrage;
        this.internships = internships;
        this.calculator = calculator;
    }

    /** Hours done against hours due, the difference, the price and what the extra hours are worth (never below 0). */
    public record Balance(BigDecimal done, BigDecimal due, BigDecimal extra, BigDecimal rate, BigDecimal amount) {
    }

    public record SemesterBalance(UUID periodId, String name, LocalDate startDate, LocalDate endDate, Balance day,
            Balance evening) {
    }

    public record Overtime(UUID teacherId, String teacherName, String employeeNumber, String gradeLabel,
            boolean permanent, String yearCode, List<SemesterBalance> semesters, Balance supervision,
            BigDecimal dayAmount, BigDecimal eveningAmount, BigDecimal supervisionAmount, BigDecimal totalAmount) {
    }

    public List<Overtime> all() {
        return all(null);
    }

    /** Every active teacher's overtime in an academic year (the current one when none is given). */
    public List<Overtime> all(UUID academicYearId) {
        AcademicYearInfo year = yearOf(academicYearId);
        return teaching.payTermsOfActiveTeachers().stream().sorted(Comparator.comparing(TeacherPayTerms::fullName))
                .map(t -> of(t, year)).toList();
    }

    public Overtime of(UUID teacherId) {
        return of(teaching.payTermsOf(teacherId).orElseThrow(() -> new NotFoundException("Teacher", teacherId)),
                yearOf(null));
    }

    private AcademicYearInfo yearOf(UUID academicYearId) {
        return academicYearId == null ? parametrage.currentAcademicYear().orElse(null)
                : parametrage.findAcademicYear(academicYearId)
                        .orElseThrow(() -> new NotFoundException("AcademicYear", academicYearId));
    }

    private Overtime of(TeacherPayTerms t, AcademicYearInfo year) {
        List<AcademicPeriodInfo> periods = year == null ? List.of()
                : parametrage.periodsOf(year.id()).stream().sorted(Comparator.comparing(AcademicPeriodInfo::orderIndex))
                        .toList();
        Map<StatementItemKind, Map<UUID, Integer>> corrected = calculator.correctedMinutes(t.teacherId());
        Map<UUID, Integer> correctedSessions = corrected.getOrDefault(StatementItemKind.TEACHING, Map.of());
        LocalTime eveningStart = calculator.eveningStart();
        List<SemesterBalance> semesters = new ArrayList<>();
        BigDecimal dayAmount = BigDecimal.ZERO;
        BigDecimal eveningAmount = BigDecimal.ZERO;
        for (AcademicPeriodInfo p : periods) {
            // A semester's months for pay: September to February, or March to August.
            LocalDate from = TeacherPaymentService.paidFrom(p);
            LocalDate to = TeacherPaymentService.paidTo(p);
            List<TeacherHoursInfo> hours = attendance.validatedTeacherHours(t.teacherId(), from,
                    TeacherFeeRules.doneBy(to, LocalDate.now()));
            Map<UUID, SessionInfo> sessions = schedule.findSessions(hours.stream().map(TeacherHoursInfo::sessionId)
                    .filter(Objects::nonNull).toList()).stream().collect(Collectors.toMap(SessionInfo::id, Function.identity()));
            BigDecimal day = BigDecimal.ZERO;
            BigDecimal dayAsVisiting = BigDecimal.ZERO;
            BigDecimal evening = BigDecimal.ZERO;
            for (TeacherHoursInfo h : hours) {
                SessionInfo s = sessions.get(h.sessionId());
                Integer minutes = h.sessionId() == null ? null : correctedSessions.get(h.sessionId());
                BigDecimal taught = minutes == null ? h.hours()
                        : BigDecimal.valueOf(minutes).divide(BigDecimal.valueOf(60), 2, RoundingMode.HALF_UP);
                if (s != null && TeacherFeeRules.isEvening(s.startTime(), eveningStart)) {
                    evening = evening.add(taught);
                } else if (t.permanent() && !t.permanentOn(h.date())) {
                    // Taught as a vacataire, before his permanent contract: all paid, none of it in his charge.
                    dayAsVisiting = dayAsVisiting.add(taught);
                } else {
                    day = day.add(taught);
                }
            }
            // Hours are due from the start of a semester: one not started yet owes none, nor one he finished as a
            // vacataire.
            boolean started = !from.isAfter(LocalDate.now());
            BigDecimal charge = calculator.chargeOf(t, from);
            BigDecimal dayDue = started && t.permanentOn(to) && charge != null ? charge : BigDecimal.ZERO;
            Balance dayBalance = withVisiting(balance(day, dayDue, t.dayRate()), dayAsVisiting,
                    t.asVisiting().dayRate());
            Balance eveningBalance = balance(evening, BigDecimal.ZERO, t.eveningRate());
            dayAmount = dayAmount.add(dayBalance.amount());
            eveningAmount = eveningAmount.add(eveningBalance.amount());
            semesters.add(new SemesterBalance(p.id(), p.name(), from, to, dayBalance, eveningBalance));
        }

        // PFE students of the year (approved internships of a nature with a defense).
        var ofYear = year == null ? List.<tn.tekup.unitek.stages.api.SupervisionInfo>of()
                : internships.pfeSupervisionsOf(t.teacherId()).stream()
                        .filter(s -> year.id().equals(s.academicYearId())).toList();
        // Students approved while he was a vacataire are all paid, and not in his grade's number.
        long studentsAsVisiting = ofYear.stream().filter(s -> t.permanent() && !t.permanentOn(s.approvedOn())).count();
        long students = ofYear.size() - studentsAsVisiting;
        // His grade's number, for the weeks left in the year when he became permanent during it.
        int studentsDue = t.permanent() ? calculator.includedStudents(t, year == null ? null : year.id()) : 0;
        Balance supervision = withVisiting(balance(BigDecimal.valueOf(students), BigDecimal.valueOf(studentsDue),
                t.supervisionRate()), BigDecimal.valueOf(studentsAsVisiting),
                t.asVisiting().supervisionRate());
        return new Overtime(t.teacherId(), t.fullName(), t.employeeNumber(), t.gradeLabel(), t.permanent(),
                year == null ? null : year.code(), semesters, supervision, dayAmount, eveningAmount,
                supervision.amount(), dayAmount.add(eveningAmount).add(supervision.amount()));
    }

    /**
     * Work done as a vacataire, before the permanent contract: added to what was done and all of it paid, without
     * filling the charge (a shortfall stays one).
     */
    private static Balance withVisiting(Balance b, BigDecimal visiting, BigDecimal visitingRate) {
        if (visiting.signum() == 0) {
            return b;
        }
        BigDecimal extra = b.extra().signum() >= 0 ? b.extra().add(visiting) : b.extra();
        return new Balance(b.done().add(visiting), b.due(), extra, b.rate(),
                b.amount().add(TeacherFeeRules.amount(visiting, visitingRate)));
    }

    private static Balance balance(BigDecimal done, BigDecimal due, BigDecimal rate) {
        BigDecimal extra = done.subtract(due);
        BigDecimal amount = extra.signum() > 0 ? TeacherFeeRules.amount(extra, rate) : BigDecimal.ZERO;
        return new Balance(done, due, extra, rate, amount);
    }
}
