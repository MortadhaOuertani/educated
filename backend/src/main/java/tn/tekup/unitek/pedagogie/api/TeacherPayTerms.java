package tn.tekup.unitek.pedagogie.api;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/**
 * How a teacher is paid, from his grade: whether he is permanent (paid for evening work, day hours beyond the grade's
 * hours per semester, and PFE students above the grade's number) or a vacataire (paid for everything), and the
 * grade's prices in TND. A vacataire who became permanent has {@code permanentSince}, the Monday his contract
 * started: his work before it is paid as a vacataire's, from it as a permanent teacher's; {@code visiting} holds the
 * prices of the grade he had then (null when it was not kept: his grade's prices apply).
 */
public record TeacherPayTerms(UUID teacherId, String fullName, String employeeNumber, boolean permanent,
        String gradeLabel, BigDecimal dayRate, BigDecimal eveningRate, BigDecimal invigilationRate,
        BigDecimal eveningInvigilationRate, BigDecimal supervisionRate, Integer studentsToSupervise,
        BigDecimal juryRate, BigDecimal reporterRate, Integer semesterHours, LocalDate permanentSince,
        Rates visiting) {

    /** A grade's label and prices, in TND. */
    public record Rates(String gradeLabel, BigDecimal dayRate, BigDecimal eveningRate, BigDecimal invigilationRate,
            BigDecimal eveningInvigilationRate, BigDecimal supervisionRate, BigDecimal juryRate,
            BigDecimal reporterRate) {
    }

    public TeacherPayTerms(UUID teacherId, String fullName, String employeeNumber, boolean permanent,
            String gradeLabel, BigDecimal dayRate, BigDecimal eveningRate, BigDecimal invigilationRate,
            BigDecimal eveningInvigilationRate, BigDecimal supervisionRate, Integer studentsToSupervise,
            BigDecimal juryRate, BigDecimal reporterRate, Integer semesterHours, LocalDate permanentSince) {
        this(teacherId, fullName, employeeNumber, permanent, gradeLabel, dayRate, eveningRate, invigilationRate,
                eveningInvigilationRate, supervisionRate, studentsToSupervise, juryRate, reporterRate, semesterHours,
                permanentSince, null);
    }

    /** His terms as a vacataire, before his permanent contract (his own terms when he never was one). */
    public TeacherPayTerms asVisiting() {
        return permanentSince == null ? this : on(permanentSince.minusDays(1));
    }

    /** His terms for the work of a day: before his permanent contract, the prices of the grade he had then. */
    public TeacherPayTerms on(LocalDate day) {
        if (visiting == null || permanentOn(day)) {
            return this;
        }
        return new TeacherPayTerms(teacherId, fullName, employeeNumber, permanent, visiting.gradeLabel(),
                visiting.dayRate(), visiting.eveningRate(), visiting.invigilationRate(),
                visiting.eveningInvigilationRate(), visiting.supervisionRate(), studentsToSupervise,
                visiting.juryRate(), visiting.reporterRate(), semesterHours, permanentSince, visiting);
    }

    /** Whether his work of that day is paid as a permanent teacher's: from the week his contract started. */
    public boolean permanentOn(LocalDate day) {
        return permanent && (permanentSince == null || day == null || !day.isBefore(permanentSince));
    }
}
