package tn.tekup.unitek.emploidutemps.service;

import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.emploidutemps.domain.OccurrenceStatus;
import tn.tekup.unitek.emploidutemps.domain.SessionOccurrence;
import tn.tekup.unitek.emploidutemps.domain.SessionOccurrenceRepository;

/**
 * Contrôle des créneaux: the scheduled sessions of a period that need a correction. Two sessions overlap in the same
 * room, with the same teacher or for the same class; or a session has no teacher or no room.
 */
@Service
@Transactional(readOnly = true)
public class SlotControlService {

    /** What two overlapping sessions share. */
    public enum ConflictKind {
        ROOM, TEACHER, CLASS
    }

    /** Two sessions at the same time on the same room, teacher or class; overlap in minutes. */
    public record Conflict(ConflictKind kind, UUID resourceId, SessionOccurrence first, SessionOccurrence second,
            long overlapMinutes) {
    }

    public record Report(int scheduled, List<Conflict> conflicts, List<SessionOccurrence> withoutTeacher,
            List<SessionOccurrence> withoutRoom) {
    }

    private final SessionOccurrenceRepository sessions;

    SlotControlService(SessionOccurrenceRepository sessions) {
        this.sessions = sessions;
    }

    public Report check(LocalDate from, LocalDate to) {
        List<SessionOccurrence> scheduled = sessions
                .findAllByStatusAndSessionDateBetweenOrderBySessionDateAscStartTimeAsc(OccurrenceStatus.SCHEDULED, from, to);
        List<Conflict> conflicts = new ArrayList<>();
        conflicts.addAll(overlaps(scheduled, ConflictKind.ROOM, SessionOccurrence::getRoomId));
        conflicts.addAll(overlaps(scheduled, ConflictKind.TEACHER, SessionOccurrence::getTeacherId));
        conflicts.addAll(overlaps(scheduled, ConflictKind.CLASS, SessionOccurrence::getSchoolClassId));
        conflicts.sort(Comparator.comparing((Conflict c) -> c.first().getSessionDate())
                .thenComparing(c -> c.first().getStartTime()));
        return new Report(scheduled.size(), conflicts,
                scheduled.stream().filter(s -> s.getTeacherId() == null).toList(),
                scheduled.stream().filter(s -> s.getRoomId() == null).toList());
    }

    /** The overlapping pairs among the sessions of the same day and the same resource (room, teacher or class). */
    static List<Conflict> overlaps(List<SessionOccurrence> sessions, ConflictKind kind,
            Function<SessionOccurrence, UUID> resource) {
        Map<String, List<SessionOccurrence>> byDayAndResource = sessions.stream()
                .filter(s -> resource.apply(s) != null)
                .collect(Collectors.groupingBy(s -> s.getSessionDate() + "|" + resource.apply(s)));
        List<Conflict> conflicts = new ArrayList<>();
        for (List<SessionOccurrence> group : byDayAndResource.values()) {
            group.sort(Comparator.comparing(SessionOccurrence::getStartTime));
            for (int i = 0; i < group.size(); i++) {
                for (int j = i + 1; j < group.size(); j++) {
                    SessionOccurrence a = group.get(i);
                    SessionOccurrence b = group.get(j);
                    if (!b.getStartTime().isBefore(a.getEndTime())) {
                        break; // sorted by start: later sessions start even later
                    }
                    var end = a.getEndTime().isBefore(b.getEndTime()) ? a.getEndTime() : b.getEndTime();
                    conflicts.add(new Conflict(kind, resource.apply(a), a, b,
                            Duration.between(b.getStartTime(), end).toMinutes()));
                }
            }
        }
        return conflicts;
    }
}
