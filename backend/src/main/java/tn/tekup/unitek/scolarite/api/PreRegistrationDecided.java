package tn.tekup.unitek.scolarite.api;

import java.util.UUID;

/** A pre-registration was accepted or refused (status ACCEPTED or REJECTED); the candidate is told by email. */
public record PreRegistrationDecided(UUID establishmentId, UUID requestId, Long fileNumber, String status,
        String fullName, String email, String note) {
}
