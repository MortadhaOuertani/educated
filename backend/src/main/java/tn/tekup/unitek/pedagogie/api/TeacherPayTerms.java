package tn.tekup.unitek.pedagogie.api;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * How a teacher is paid, from his grade: whether he is permanent (paid for evening work, day hours beyond the grade's
 * hours per semester, and PFE students above the grade's number) or a vacataire (paid for everything), and the
 * grade's prices in TND.
 */
public record TeacherPayTerms(UUID teacherId, String fullName, String employeeNumber, boolean permanent,
        String gradeLabel, BigDecimal dayRate, BigDecimal eveningRate, BigDecimal invigilationRate,
        BigDecimal eveningInvigilationRate, BigDecimal supervisionRate, Integer studentsToSupervise,
        BigDecimal juryRate, BigDecimal reporterRate, Integer semesterHours) {
}
