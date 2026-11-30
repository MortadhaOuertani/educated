package tn.tekup.unitek.finances.api;

import java.util.UUID;

/**
 * A teacher answered about his month: VALIDATED it, WITHDREW his validation, or CLAIMED (flagged lines or described
 * a problem on the month, {@code claims} lines). The staff who handle teacher fees are told, with a notification
 * opening the month.
 */
public record TeacherStatementAnswered(UUID establishmentId, UUID statementId, UUID teacherId, String teacherName,
        int year, int month, String answer, int claims) {
}
