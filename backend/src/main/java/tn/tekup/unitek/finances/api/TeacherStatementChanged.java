package tn.tekup.unitek.finances.api;

import java.util.UUID;

/**
 * The direction approved a teacher's month (status APPROVED) or sent it back to him to check again (OPEN): the
 * teacher is told.
 */
public record TeacherStatementChanged(UUID establishmentId, UUID teacherId, int year, int month, String status) {
}
