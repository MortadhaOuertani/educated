package tn.tekup.unitek.stages.api;

import java.time.LocalDate;
import java.util.UUID;

/** A PFE student supervised by a teacher, from the day the internship was approved, with the internship's dates. */
public record SupervisionInfo(UUID internshipId, UUID teacherId, UUID studentId, UUID academicYearId,
        LocalDate approvedOn, String title, LocalDate startDate, LocalDate endDate) {
}
