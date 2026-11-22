package tn.tekup.educated.shared.security;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import tn.tekup.educated.shared.domain.PersonType;

/**
 * Lets the demo data seeders call services that record who did something (approved, processed, published...)
 * outside of a web request. Only used when {@code educated.bootstrap.demo-extras} is on.
 */
public final class DemoDataUser {

    /** Stored as "done by" on records created by the demo seeders when no real account is used. */
    public static final UUID ID = UUID.nameUUIDFromBytes("educated-demo-data".getBytes(StandardCharsets.UTF_8));

    private DemoDataUser() {
    }

    /** Runs the work as the given account (or {@link #ID}), then puts back the user that was there before. */
    public static void runAs(UUID userId, Runnable work) {
        var previous = CurrentUserHolder.get();
        CurrentUserHolder.set(new CurrentUser(userId, null, "demo-data", null, "Données", "de démonstration",
                PersonType.STAFF, null, true));
        try {
            work.run();
        } finally {
            previous.ifPresentOrElse(CurrentUserHolder::set, CurrentUserHolder::clear);
        }
    }
}
