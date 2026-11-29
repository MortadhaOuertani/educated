package tn.tekup.unitek.assiduite.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.assiduite.domain.AttendanceRecord;
import tn.tekup.unitek.assiduite.domain.AttendanceSheet;
import tn.tekup.unitek.assiduite.domain.AttendanceSheetRepository;
import tn.tekup.unitek.assiduite.domain.AttendanceSheetStatus;
import tn.tekup.unitek.assiduite.domain.AttendanceStatus;
import tn.tekup.unitek.assiduite.domain.RequestStatus;
import tn.tekup.unitek.assiduite.domain.StudentAbsenceRequestRepository;
import tn.tekup.unitek.assiduite.domain.TeacherAttendanceRepository;
import tn.tekup.unitek.emploidutemps.api.ScheduleDirectory;
import tn.tekup.unitek.emploidutemps.api.SessionInfo;

/**
 * Pilotage des absences: absence rates of a period by class and by subject, counted on confirmed calls only, and
 * how many calls of the period were made. Also the counts the dashboard shows (calls not made, hours to validate,
 * justifications waiting).
 */
@Service
@Transactional(readOnly = true)
public class AbsencePilotService {

    /** Absences among the attendance lines of a class, a subject or the whole period. */
    public record Rate(UUID key, int lines, int absences, int unjustified, int late) {
        public BigDecimal percent() {
            return lines == 0 ? BigDecimal.ZERO
                    : BigDecimal.valueOf(absences * 1000L / lines).movePointLeft(1);
        }
    }

    public record Pilot(int callsDue, int callsDone, Rate overall, List<Rate> byClass, List<Rate> bySubject,
            Map<UUID, SessionInfo> sessions) {
    }

    public record Attention(int callsDue, int callsNotDone, BigDecimal absencePercent, long hoursToValidate,
            long justificationsWaiting) {
    }

    private final ScheduleDirectory schedule;
    private final AttendanceSheetRepository sheets;
    private final TeacherAttendanceRepository teacherHours;
    private final StudentAbsenceRequestRepository absenceRequests;

    AbsencePilotService(ScheduleDirectory schedule, AttendanceSheetRepository sheets,
            TeacherAttendanceRepository teacherHours, StudentAbsenceRequestRepository absenceRequests) {
        this.schedule = schedule;
        this.sheets = sheets;
        this.teacherHours = teacherHours;
        this.absenceRequests = absenceRequests;
    }

    /** The period's rates; a null class means every class. Only sessions already over count as calls due. */
    public Pilot pilot(LocalDate from, LocalDate to, UUID schoolClassId, LocalDateTime now) {
        List<SessionInfo> due = schedule.scheduledBetween(from, to).stream()
                .filter(s -> schoolClassId == null || schoolClassId.equals(s.schoolClassId()))
                .filter(s -> !LocalDateTime.of(s.date(), s.endTime()).isAfter(now))
                .toList();
        Map<UUID, SessionInfo> byId = due.stream().collect(Collectors.toMap(SessionInfo::id, s -> s, (a, b) -> a));
        List<AttendanceSheet> done = due.isEmpty() ? List.of()
                : sheets.findAllBySessionOccurrenceIdIn(byId.keySet()).stream()
                        .filter(s -> s.getStatus() != AttendanceSheetStatus.DRAFT)
                        .toList();
        List<Line> lines = new ArrayList<>();
        for (AttendanceSheet sheet : done) {
            SessionInfo session = byId.get(sheet.getSessionOccurrenceId());
            for (AttendanceRecord record : sheet.getRecords()) {
                lines.add(new Line(session.schoolClassId(), session.teachingAssignmentId(), record));
            }
        }
        return new Pilot(due.size(), done.size(), rate(null, lines), rates(lines, Line::schoolClassId),
                rates(lines, Line::teachingAssignmentId), byId);
    }

    /** The counts of the dashboard: the last 7 days' calls and absence rate, and what waits for a decision. */
    public Attention attention(LocalDateTime now) {
        Pilot week = pilot(now.toLocalDate().minusDays(6), now.toLocalDate(), null, now);
        return new Attention(week.callsDue(), week.callsDue() - week.callsDone(), week.overall().percent(),
                teacherHours.countByValidatedFalse(), absenceRequests.countByStatus(RequestStatus.PENDING));
    }

    private record Line(UUID schoolClassId, UUID teachingAssignmentId, AttendanceRecord record) {
    }

    private static List<Rate> rates(List<Line> lines, Function<Line, UUID> key) {
        Map<UUID, List<Line>> groups = new HashMap<>();
        for (Line line : lines) {
            if (key.apply(line) != null) {
                groups.computeIfAbsent(key.apply(line), k -> new ArrayList<>()).add(line);
            }
        }
        return groups.entrySet().stream().map(e -> rate(e.getKey(), e.getValue()))
                .sorted(Comparator.comparing(Rate::percent).reversed()).toList();
    }

    private static Rate rate(UUID key, List<Line> lines) {
        int absences = 0;
        int unjustified = 0;
        int late = 0;
        for (Line line : lines) {
            AttendanceRecord r = line.record();
            if (r.getStatus() == AttendanceStatus.ABSENT) {
                absences++;
                if (!r.isJustified()) {
                    unjustified++;
                }
            } else if (r.getStatus() == AttendanceStatus.LATE) {
                late++;
            }
        }
        return new Rate(key, lines.size(), absences, unjustified, late);
    }
}
