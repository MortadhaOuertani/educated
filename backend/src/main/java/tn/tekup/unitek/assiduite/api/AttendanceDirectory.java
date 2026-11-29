package tn.tekup.unitek.assiduite.api;

import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.assiduite.domain.AttendanceSheet;
import tn.tekup.unitek.assiduite.domain.AttendanceSheetRepository;
import tn.tekup.unitek.assiduite.domain.AttendanceStatus;
import tn.tekup.unitek.assiduite.domain.TeacherAttendance;
import tn.tekup.unitek.assiduite.domain.TeacherAttendanceRepository;

/** Read-only access for other modules (teacher payments are based on validated hours). */
@Service
@Transactional(readOnly = true)
public class AttendanceDirectory {

    private final TeacherAttendanceRepository teacherAttendance;
    private final AttendanceSheetRepository sheets;

    AttendanceDirectory(TeacherAttendanceRepository teacherAttendance, AttendanceSheetRepository sheets) {
        this.teacherAttendance = teacherAttendance;
        this.sheets = sheets;
    }

    public List<TeacherHoursInfo> validatedTeacherHours(UUID teacherId, LocalDate from, LocalDate to) {
        return teacherAttendance.findAllByTeacherIdAndValidatedTrueAndSessionDateBetweenOrderBySessionDate(teacherId,
                        from, to).stream()
                .map(t -> new TeacherHoursInfo(t.getId(), t.getTeacherId(), t.getSessionOccurrenceId(),
                        t.getSessionDate(), t.getHours()))
                .toList();
    }

    /**
     * Presence, counted hours and attendance call of each of these sessions of a teacher, by session id. A session
     * without a recorded presence or call is simply missing from the map's values for those parts.
     */
    public Map<UUID, TeacherSessionFact> sessionFacts(UUID teacherId, LocalDate from, LocalDate to,
            Collection<UUID> sessionIds) {
        Map<UUID, TeacherAttendance> presence = teacherAttendance
                .findAllByTeacherIdAndSessionDateBetweenOrderBySessionDate(teacherId, from, to).stream()
                .collect(Collectors.toMap(TeacherAttendance::getSessionOccurrenceId, Function.identity(), (a, b) -> a));
        Map<UUID, AttendanceSheet> calls = sheets.findAllBySessionOccurrenceIdIn(sessionIds).stream()
                .collect(Collectors.toMap(AttendanceSheet::getSessionOccurrenceId, Function.identity(), (a, b) -> a));
        Map<UUID, TeacherSessionFact> facts = new HashMap<>();
        for (UUID id : sessionIds) {
            TeacherAttendance t = presence.get(id);
            AttendanceSheet call = calls.get(id);
            int students = call == null ? 0 : call.getRecords().size();
            int absent = call == null ? 0
                    : (int) call.getRecords().stream().filter(r -> r.getStatus() == AttendanceStatus.ABSENT).count();
            facts.put(id, new TeacherSessionFact(id, t == null ? null : t.getId(),
                    t == null || t.getStatus() == null ? null : t.getStatus().name(), t == null ? null : t.getHours(),
                    t != null && t.isValidated(), call == null ? null : call.getCreatedAt(),
                    call == null ? null : call.getConfirmedAt(), students, absent));
        }
        return facts;
    }
}
