package tn.tekup.unitek.stages.api;

import java.util.UUID;

/** A PFE student asks their academic supervisor for the authorization to request a defense. */
public record InternshipAuthorizationRequested(UUID establishmentId, UUID internshipId, UUID teacherId) {
}
