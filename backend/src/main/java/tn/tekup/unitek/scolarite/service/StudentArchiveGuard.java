package tn.tekup.unitek.scolarite.service;

import org.springframework.stereotype.Component;
import tn.tekup.unitek.scolarite.domain.DocumentRequestRepository;
import tn.tekup.unitek.scolarite.domain.SanctionRepository;
import tn.tekup.unitek.scolarite.domain.Student;
import tn.tekup.unitek.shared.archive.ArchiveGuard;
import tn.tekup.unitek.shared.web.BusinessRuleException;

/** Only a student without history can be deleted (created by mistake); the others are withdrawn. */
@Component
class StudentArchiveGuard implements ArchiveGuard {

    private final DocumentRequestRepository requests;
    private final SanctionRepository sanctions;

    StudentArchiveGuard(DocumentRequestRepository requests, SanctionRepository sanctions) {
        this.requests = requests;
        this.sanctions = sanctions;
    }

    @Override
    public String type() {
        return "Student";
    }

    @Override
    public void check(Object entity) {
        Student student = (Student) entity;
        boolean used = !student.getEnrollments().isEmpty() || requests.existsByStudent_Id(student.getId())
                || sanctions.existsByStudent_Id(student.getId());
        if (used) {
            throw new BusinessRuleException("student.used",
                    "This student has enrollments, requests or sanctions: change their status instead.");
        }
    }
}
