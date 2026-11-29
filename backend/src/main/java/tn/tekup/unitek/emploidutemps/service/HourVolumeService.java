package tn.tekup.unitek.emploidutemps.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.emploidutemps.domain.OccurrenceStatus;
import tn.tekup.unitek.emploidutemps.domain.SessionOccurrence;
import tn.tekup.unitek.emploidutemps.domain.SessionOccurrenceRepository;

/**
 * Volume horaire: for each teaching assignment (a subject taught to a class), the minutes of its sessions that are
 * scheduled, already held (ended and not cancelled) and cancelled. The planned volume comes from the assignment.
 */
@Service
@Transactional(readOnly = true)
public class HourVolumeService {

    /** Minutes of the sessions of one assignment. */
    public record Volume(long scheduledMinutes, long doneMinutes, long cancelledMinutes) {
    }

    private final SessionOccurrenceRepository sessions;

    HourVolumeService(SessionOccurrenceRepository sessions) {
        this.sessions = sessions;
    }

    public Map<UUID, Volume> volumes(Collection<UUID> teachingAssignmentIds, LocalDateTime now) {
        Map<UUID, long[]> minutes = new HashMap<>();
        if (!teachingAssignmentIds.isEmpty()) {
            for (SessionOccurrence s : sessions.findAllByTeachingAssignmentIdIn(teachingAssignmentIds)) {
                long[] m = minutes.computeIfAbsent(s.getTeachingAssignmentId(), k -> new long[3]);
                long length = Duration.between(s.getStartTime(), s.getEndTime()).toMinutes();
                if (s.getStatus() == OccurrenceStatus.CANCELLED) {
                    m[2] += length;
                    continue;
                }
                m[0] += length;
                if (!LocalDateTime.of(s.getSessionDate(), s.getEndTime()).isAfter(now)) {
                    m[1] += length;
                }
            }
        }
        Map<UUID, Volume> result = new HashMap<>();
        for (UUID id : teachingAssignmentIds) {
            long[] m = minutes.getOrDefault(id, new long[3]);
            result.put(id, new Volume(m[0], m[1], m[2]));
        }
        return result;
    }

    /** Minutes to hours with two decimals (90 → 1.50). */
    public static BigDecimal hours(long minutes) {
        return BigDecimal.valueOf(minutes).divide(BigDecimal.valueOf(60), 2, RoundingMode.HALF_UP);
    }
}
