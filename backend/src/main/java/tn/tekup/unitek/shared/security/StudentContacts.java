package tn.tekup.unitek.shared.security;

import java.util.Optional;
import java.util.UUID;

/** A student's identity and email, to make their sign-in account. Implemented by the scolarité module. */
public interface StudentContacts {

    record StudentContact(String matricule, String email, String firstName, String lastName) {
    }

    Optional<StudentContact> contactOf(UUID studentId);
}
