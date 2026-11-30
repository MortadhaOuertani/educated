package tn.tekup.unitek.finances.api;

import java.util.UUID;

/**
 * The direction approved a teacher's month (status APPROVED), sent it back to him to check again (OPEN), or reminds
 * him that it waits for his approval (REMINDER): the teacher is told, with a notification pointing to the month.
 */
public record TeacherStatementChanged(UUID establishmentId, UUID statementId, UUID teacherId, int year, int month,
        String status) {
}
