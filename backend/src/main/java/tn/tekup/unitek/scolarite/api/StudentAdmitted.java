package tn.tekup.unitek.scolarite.api;

import java.util.UUID;

/**
 * An accepted candidate became a student with a pending enrollment. Published inside the accepting transaction, so
 * the fee plan is made in it too (a refusal there cancels the acceptance). paymentModeId may be null: the level's
 * usual instalments then, the mode being chosen later from the student's file.
 */
public record StudentAdmitted(UUID establishmentId, UUID studentId, UUID enrollmentId, UUID academicYearId,
        UUID studyLevelId, UUID paymentModeId) {
}
