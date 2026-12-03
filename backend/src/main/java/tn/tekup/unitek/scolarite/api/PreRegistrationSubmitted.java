package tn.tekup.unitek.scolarite.api;

import java.util.UUID;

/** A candidate sent the public pre-registration form: the staff is told, the candidate gets an acknowledgement. */
public record PreRegistrationSubmitted(UUID establishmentId, UUID requestId, Long fileNumber, String fullName,
        String email) {
}
