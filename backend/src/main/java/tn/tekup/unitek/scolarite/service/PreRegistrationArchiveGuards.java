package tn.tekup.unitek.scolarite.service;

import org.springframework.stereotype.Component;
import tn.tekup.unitek.scolarite.domain.Enrollment;
import tn.tekup.unitek.scolarite.domain.EnrollmentStatus;
import tn.tekup.unitek.scolarite.domain.PreRegistrationRequest;
import tn.tekup.unitek.scolarite.domain.PreRegistrationStatus;
import tn.tekup.unitek.shared.archive.ArchiveGuard;
import tn.tekup.unitek.shared.web.BusinessRuleException;

/** Deleting a pre-registration or an enrollment: only while nothing was made from it. */
final class PreRegistrationArchiveGuards {

    private PreRegistrationArchiveGuards() {
    }

    /** An accepted request made a student: delete or change the student instead. */
    @Component
    static class RequestGuard implements ArchiveGuard {
        @Override
        public String type() {
            return "PreRegistrationRequest";
        }

        @Override
        public void check(Object entity) {
            PreRegistrationStatus status = ((PreRegistrationRequest) entity).getStatus();
            if (status == PreRegistrationStatus.ACCEPTED || status == PreRegistrationStatus.CONVERTED) {
                throw new BusinessRuleException("preRegistration.decided",
                        "This request is accepted: change the student's record instead.");
            }
        }
    }

    /** A validated enrollment is history (notes, absences): cancel it instead. */
    @Component
    static class EnrollmentGuard implements ArchiveGuard {
        @Override
        public String type() {
            return "Enrollment";
        }

        @Override
        public void check(Object entity) {
            EnrollmentStatus status = ((Enrollment) entity).getStatus();
            if (status != EnrollmentStatus.PENDING && status != EnrollmentStatus.CANCELLED) {
                throw new BusinessRuleException("enrollment.active",
                        "A validated enrollment cannot be deleted: cancel it instead.");
            }
        }
    }
}
