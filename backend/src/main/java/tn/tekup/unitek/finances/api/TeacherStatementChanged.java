package tn.tekup.unitek.finances.api;

import java.util.UUID;

/**
 * The direction approved a teacher's month (status APPROVED), took that approval back (DISAPPROVED), sent it back to
 * him to check again (OPEN), reminds him that it waits for his approval (REMINDER), or the Super Admin validated it
 * for him (VALIDATED_FOR_YOU) or took that back (WITHDRAWN_FOR_YOU): the teacher is told, with a notification opening
 * the month.
 */
public record TeacherStatementChanged(UUID establishmentId, UUID statementId, UUID teacherId, int year, int month,
        String status) {
}
