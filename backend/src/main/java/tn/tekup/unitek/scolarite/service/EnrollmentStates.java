package tn.tekup.unitek.scolarite.service;

import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.shared.archive.StateAction;

/** Cancels an enrollment (the student leaves the class) and restores it. */
@Component
class EnrollmentStates implements StateAction {

    private final EnrollmentService enrollments;

    EnrollmentStates(EnrollmentService enrollments) {
        this.enrollments = enrollments;
    }

    @Override
    public String type() {
        return "Enrollment";
    }

    @Override
    public Set<String> actions() {
        return Set.of("CANCEL", "RESTORE");
    }

    @Override
    public void apply(UUID id, String action) {
        if (action.equals("CANCEL")) {
            enrollments.cancel(id);
        } else {
            enrollments.restore(id);
        }
    }
}
