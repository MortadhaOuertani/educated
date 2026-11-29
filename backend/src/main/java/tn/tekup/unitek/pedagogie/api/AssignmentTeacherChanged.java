package tn.tekup.unitek.pedagogie.api;

import java.time.LocalDate;
import java.util.UUID;

/**
 * The teacher of an assignment changed and its sessions should follow: the timetable module gives the scheduled
 * sessions between `from` and `to` (both included; null = no limit) to the new teacher (null = none).
 */
public record AssignmentTeacherChanged(UUID establishmentId, UUID teachingAssignmentId, UUID teacherId,
        LocalDate from, LocalDate to) {
}
