package tn.tekup.unitek.emploidutemps.api;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.emploidutemps.domain.SessionOccurrence;
import tn.tekup.unitek.emploidutemps.domain.SessionOccurrenceRepository;
import tn.tekup.unitek.emploidutemps.domain.TimeSlotTemplate;
import tn.tekup.unitek.emploidutemps.domain.TimeSlotTemplateRepository;
import tn.tekup.unitek.emploidutemps.domain.TimeSlotType;

/** Read-only access to dated sessions for other modules (attendance calls, teacher hours). */
@Service
@Transactional(readOnly = true)
public class ScheduleDirectory {

    /** When the evening starts if no evening time slot is set up. */
    private static final java.time.LocalTime DEFAULT_EVENING_START = java.time.LocalTime.of(18, 0);

    private final SessionOccurrenceRepository sessions;
    private final TimeSlotTemplateRepository timeSlots;
    private final tn.tekup.unitek.emploidutemps.domain.CalendarClosureRepository closures;

    ScheduleDirectory(SessionOccurrenceRepository sessions, TimeSlotTemplateRepository timeSlots,
            tn.tekup.unitek.emploidutemps.domain.CalendarClosureRepository closures) {
        this.sessions = sessions;
        this.timeSlots = timeSlots;
        this.closures = closures;
    }

    /** A day or days without classes of the university calendar: PUBLIC_HOLIDAY, VACATION or OTHER. */
    public record ClosureInfo(String type, String label, LocalDate startDate, LocalDate endDate) {
    }

    /** The days without classes that touch the given dates, in date order. */
    public List<ClosureInfo> closuresBetween(LocalDate from, LocalDate to) {
        return closures.findAll().stream()
                .filter(c -> !c.getEndDate().isBefore(from) && !c.getStartDate().isAfter(to))
                .sorted(java.util.Comparator.comparing(tn.tekup.unitek.emploidutemps.domain.CalendarClosure::getStartDate))
                .map(c -> new ClosureInfo(c.getClosureType().name(), c.getLabel(), c.getStartDate(), c.getEndDate()))
                .toList();
    }

    /**
     * When evening classes start: the start of the first evening time slot (S5), or 18:00 if there is none. Work that
     * starts at or after it (a session, an exam, a defense) is evening work.
     */
    public java.time.LocalTime eveningStart() {
        return timeSlots.findAllByOrderByOrderIndex().stream().filter(s -> s.getSlotType() == TimeSlotType.EVENING)
                .map(TimeSlotTemplate::getStartTime).min(java.time.LocalTime::compareTo).orElse(DEFAULT_EVENING_START);
    }

    public Optional<SessionInfo> findSession(UUID id) {
        return sessions.findById(id).map(ScheduleDirectory::toInfo);
    }

    public List<SessionInfo> findSessions(Collection<UUID> ids) {
        return sessions.findAllById(ids).stream().map(ScheduleDirectory::toInfo).toList();
    }

    public List<SessionInfo> sessionsOfClass(UUID schoolClassId, LocalDate from, LocalDate to) {
        return sessions.findAllBySchoolClassIdAndSessionDateBetweenOrderBySessionDateAscStartTimeAsc(schoolClassId,
                from, to).stream().map(ScheduleDirectory::toInfo).toList();
    }

    public List<SessionInfo> sessionsOfTeacher(UUID teacherId, LocalDate from, LocalDate to) {
        return sessions.findAllByTeacherIdAndSessionDateBetweenOrderBySessionDateAscStartTimeAsc(teacherId, from, to)
                .stream().map(ScheduleDirectory::toInfo).toList();
    }

    /** Every session not cancelled between two dates, all classes (absence overview, calls to do). */
    public List<SessionInfo> scheduledBetween(LocalDate from, LocalDate to) {
        return sessions.findAllByStatusAndSessionDateBetweenOrderBySessionDateAscStartTimeAsc(
                tn.tekup.unitek.emploidutemps.domain.OccurrenceStatus.SCHEDULED, from, to)
                .stream().map(ScheduleDirectory::toInfo).toList();
    }

    private static SessionInfo toInfo(SessionOccurrence s) {
        return new SessionInfo(s.getId(), s.getTeachingAssignmentId(), s.getTeacherId(), s.getSubjectId(),
                s.getSchoolClassId(), s.getRoomId(), s.getSessionDate(), s.getStartTime(), s.getEndTime(),
                s.getSessionType(), s.getStatus().name(), s.isMakeUp());
    }
}
