package tn.tekup.unitek.shared.security;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Read-only view of the establishments (tenants). Implemented by the parametrage module. */
public interface EstablishmentDirectory {

    List<UUID> allEstablishmentIds();

    boolean exists(UUID establishmentId);

    /** The active establishment with this code (the public pre-registration page names it). */
    Optional<UUID> idOfCode(String code);

    /** Display name of an establishment (its French name). */
    Optional<String> nameOf(UUID establishmentId);
}
