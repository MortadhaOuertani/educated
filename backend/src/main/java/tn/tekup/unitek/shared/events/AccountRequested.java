package tn.tekup.unitek.shared.events;

import java.util.UUID;
import tn.tekup.unitek.shared.domain.PersonType;

/**
 * A person needs a sign-in account (an accepted candidate): the administration module creates it after the commit
 * and sends the sign-in details by email.
 */
public record AccountRequested(UUID establishmentId, PersonType personType, UUID personId, String username,
        String email, String firstName, String lastName, String roleName) {
}
