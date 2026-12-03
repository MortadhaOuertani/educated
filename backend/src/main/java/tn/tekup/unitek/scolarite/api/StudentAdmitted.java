package tn.tekup.unitek.scolarite.api;

import java.util.UUID;

/**
 * An accepted candidate became a student with a pending enrollment. Published inside the accepting transaction, so
 * the fee plan of the chosen payment mode is made in it too (a refusal there cancels the acceptance).
 */
public record StudentAdmitted(UUID establishmentId, UUID studentId, UUID enrollmentId, UUID academicYearId,
        UUID studyLevelId, UUID paymentModeId) {
}
