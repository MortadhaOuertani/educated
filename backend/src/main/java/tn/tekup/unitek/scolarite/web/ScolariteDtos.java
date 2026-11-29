package tn.tekup.unitek.scolarite.web;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import tn.tekup.unitek.parametrage.api.SchoolClassInfo;
import tn.tekup.unitek.scolarite.domain.ClassAssignment;
import tn.tekup.unitek.scolarite.domain.DocumentLanguage;
import tn.tekup.unitek.scolarite.domain.DocumentRequest;
import tn.tekup.unitek.scolarite.domain.DocumentRequestStatus;
import tn.tekup.unitek.scolarite.domain.DocumentType;
import tn.tekup.unitek.scolarite.domain.Enrollment;
import tn.tekup.unitek.scolarite.domain.EnrollmentStatus;
import tn.tekup.unitek.scolarite.domain.EnrollmentType;
import tn.tekup.unitek.scolarite.domain.Kinship;
import tn.tekup.unitek.scolarite.domain.PedagogicalStatus;
import tn.tekup.unitek.scolarite.domain.Sanction;
import tn.tekup.unitek.scolarite.domain.SanctionType;
import tn.tekup.unitek.scolarite.domain.Student;
import tn.tekup.unitek.scolarite.domain.StudentGuardian;
import tn.tekup.unitek.scolarite.domain.StudentStatus;
import tn.tekup.unitek.shared.domain.LocalizedText;
import tn.tekup.unitek.shared.domain.PersonInfo;

/** Request and response bodies of the scolarite REST API. */
final class ScolariteDtos {

    private ScolariteDtos() {
    }

    record StudentDto(UUID id, Long recordNumber, String matricule, StudentStatus status, PersonInfo person, LocalDate admissionDate,
            String baccalaureateSection, BigDecimal baccalaureateAverage, Integer baccalaureateYear,
            String previousInstitution) {
        static StudentDto from(Student s) {
            return new StudentDto(s.getId(), s.getRecordNumber(), s.getMatricule(), s.getStatus(), s.getPerson(), s.getAdmissionDate(),
                    s.getBaccalaureateSection(), s.getBaccalaureateAverage(), s.getBaccalaureateYear(),
                    s.getPreviousInstitution());
        }
    }

    record StudentRequest(@NotBlank @Size(max = 40) String matricule, @NotNull PersonInfo person,
            LocalDate admissionDate, String baccalaureateSection, BigDecimal baccalaureateAverage,
            Integer baccalaureateYear, String previousInstitution) {
    }

    record StatusRequest(@NotNull StudentStatus status) {
    }

    record StudentProfileDto(StudentDto student, SchoolClassInfo currentClass) {
    }

    record GuardianLinkDto(UUID guardianId, PersonInfo person, String profession, String kinshipCode,
            LocalizedText kinship, boolean primaryContact, boolean financialResponsible, String employer,
            String workPhone, String preferredLanguage, boolean smsOptIn) {
        static GuardianLinkDto from(StudentGuardian link) {
            return new GuardianLinkDto(link.getGuardian().getId(), link.getGuardian().getPerson(),
                    link.getGuardian().getProfession(), link.getKinship().getCode(), link.getKinship().getLabel(),
                    link.isPrimaryContact(), link.isFinancialResponsible(), link.getGuardian().getEmployer(),
                    link.getGuardian().getWorkPhone(), link.getGuardian().getPreferredLanguage(),
                    link.getGuardian().isSmsOptIn());
        }
    }

    record NewGuardianRequest(@NotNull PersonInfo person, String profession, String employer, String workPhone,
            String preferredLanguage, boolean smsOptIn, @NotBlank String kinshipCode, boolean primaryContact,
            boolean financialResponsible) {
    }

    record KinshipDto(String code, LocalizedText label) {
        static KinshipDto from(Kinship k) {
            return new KinshipDto(k.getCode(), k.getLabel());
        }
    }

    record AssignmentDto(UUID schoolClassId, String groupCode, LocalDate startDate, LocalDate endDate,
            PedagogicalStatus pedagogicalStatus) {
        static AssignmentDto from(ClassAssignment a) {
            return new AssignmentDto(a.getSchoolClassId(), a.getGroupCode(), a.getStartDate(), a.getEndDate(),
                    a.getPedagogicalStatus());
        }
    }

    record EnrollmentDto(UUID id, Long recordNumber, UUID academicYearId, UUID studyLevelId, LocalDate enrollmentDate,
            EnrollmentType enrollmentType, EnrollmentStatus status, boolean repeating, List<AssignmentDto> assignments) {
        static EnrollmentDto from(Enrollment e) {
            return new EnrollmentDto(e.getId(), e.getRecordNumber(), e.getAcademicYearId(), e.getStudyLevelId(), e.getEnrollmentDate(),
                    e.getEnrollmentType(), e.getStatus(), e.isRepeating(),
                    e.getAssignments().stream().map(AssignmentDto::from).toList());
        }
    }

    /** One line of the Inscriptions list: the enrollment, its student and its current class. */
    record EnrollmentRowDto(UUID id, Long recordNumber, UUID studentId, String matricule, String studentName, String idNumber,
            UUID studyLevelId,
            UUID schoolClassId, String groupCode, LocalDate enrollmentDate, EnrollmentType enrollmentType,
            EnrollmentStatus status, boolean repeating) {
        static EnrollmentRowDto from(Enrollment e) {
            // The current class: the assignment still open, or the last one.
            ClassAssignment current = e.getAssignments().stream().filter(a -> a.getEndDate() == null).findFirst()
                    .orElse(e.getAssignments().isEmpty() ? null : e.getAssignments().getLast());
            return new EnrollmentRowDto(e.getId(), e.getRecordNumber(), e.getStudent().getId(), e.getStudent().getMatricule(),
                    e.getStudent().getPerson().fullName().trim(),
                    e.getStudent().getPerson().nationalIdNumber() != null ? e.getStudent().getPerson().nationalIdNumber()
                            : e.getStudent().getPerson().passportNumber(),
                    e.getStudyLevelId(),
                    current == null ? null : current.getSchoolClassId(), current == null ? null : current.getGroupCode(),
                    e.getEnrollmentDate(), e.getEnrollmentType(), e.getStatus(), e.isRepeating());
        }
    }

    record EnrollRequest(@NotNull UUID schoolClassId, @NotNull EnrollmentType enrollmentType,
            @NotNull LocalDate enrollmentDate, boolean repeating) {
    }

    record ChangeClassRequest(@NotNull UUID schoolClassId, @NotNull LocalDate date) {
    }

    record SanctionDto(UUID id, Long recordNumber, SanctionType sanctionType, String reason, LocalDate incidentDate, LocalDate startDate,
            LocalDate endDate, boolean notifyGuardians, Instant notifiedAt) {
        static SanctionDto from(Sanction s) {
            return new SanctionDto(s.getId(), s.getRecordNumber(), s.getSanctionType(), s.getReason(), s.getIncidentDate(),
                    s.getStartDate(), s.getEndDate(), s.isNotifyGuardians(), s.getNotifiedAt());
        }
    }

    record SanctionRequest(@NotNull SanctionType sanctionType, @NotBlank @Size(max = 1000) String reason,
            @NotNull LocalDate incidentDate, LocalDate startDate, LocalDate endDate, boolean notifyGuardians) {
    }

    record DocumentTypeDto(UUID id, Long recordNumber, String code, LocalizedText label, DocumentLanguage language,
            boolean active) {
        static DocumentTypeDto from(DocumentType t) {
            return new DocumentTypeDto(t.getId(), t.getRecordNumber(), t.getCode(), t.getLabel(), t.getLanguage(), t.isActive());
        }
    }

    record DocumentRequestDto(UUID id, Long recordNumber, UUID studentId, String studentName, String matricule, DocumentTypeDto documentType,
            String reason, boolean hasProof, DocumentRequestStatus status, Instant requestedAt, Instant processedAt,
            String rejectionReason) {
        static DocumentRequestDto from(DocumentRequest r) {
            Student student = r.getStudent();
            return new DocumentRequestDto(r.getId(), r.getRecordNumber(), student.getId(),
                    student.getPerson() == null ? null : student.getPerson().fullName(), student.getMatricule(),
                    DocumentTypeDto.from(r.getDocumentType()), r.getReason(), r.getProofFileId() != null, r.getStatus(),
                    r.getCreatedAt(), r.getProcessedAt(), r.getRejectionReason());
        }
    }

    record StatusChangeRequest(@NotNull DocumentRequestStatus status, @Size(max = 1000) String rejectionReason) {
    }
}
