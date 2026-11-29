package tn.tekup.unitek.scolarite.web;

import org.springframework.web.bind.annotation.DeleteMapping;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import tn.tekup.unitek.scolarite.domain.EnrollmentRepository;
import tn.tekup.unitek.scolarite.domain.StudentRepository;
import tn.tekup.unitek.shared.web.ListQuery;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.scolarite.service.DocumentRequestService;
import tn.tekup.unitek.scolarite.service.EnrollmentService;
import tn.tekup.unitek.scolarite.service.SanctionService;
import tn.tekup.unitek.scolarite.service.StudentService;
import tn.tekup.unitek.scolarite.service.StudentService.GuardianData;
import tn.tekup.unitek.scolarite.service.StudentService.StudentData;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.ChangeClassRequest;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.DocumentRequestDto;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.EnrollRequest;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.EnrollmentDto;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.EnrollmentRowDto;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.GuardianLinkDto;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.KinshipDto;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.NewGuardianRequest;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.SanctionDto;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.SanctionRequest;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.StatusRequest;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.StudentDto;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.StudentRequest;
import tn.tekup.unitek.shared.web.PageResponse;

/** Back-office screens of the Scolarité module (Apprenants, Responsables, Inscriptions, Sanctions). */
@Tag(name = "Student records (scolarite)", description = "Learners, guardians, enrollments, class changes, sanctions")
@RestController
@RequestMapping("/api/scolarite")
class StudentController {

    private final StudentService students;
    private final EnrollmentService enrollments;
    private final SanctionService sanctions;
    private final DocumentRequestService documentRequests;

    private final StudentRepository studentRepository;
    private final EnrollmentRepository enrollmentRepository;

    // What each list can be filtered and sorted on (query key -> entity field); q searches the listed fields.
    private static final ListQuery.Shape STUDENTS = new ListQuery.Shape(
            Map.ofEntries(Map.entry("recordNumber", "recordNumber"), Map.entry("matricule", "matricule"),
                    Map.entry("lastName", "person.lastName"), Map.entry("firstName", "person.firstName"),
                    Map.entry("email", "person.email"), Map.entry("status", "status"),
                    Map.entry("admissionDate", "admissionDate"), Map.entry("idNumber", "person.nationalIdNumber"),
                    Map.entry("baccalaureateYear", "baccalaureateYear")),
            List.of("matricule", "person.lastName", "person.firstName", "person.email", "person.nationalIdNumber",
                    "person.passportNumber"),
            Sort.by("person.lastName", "person.firstName"));
    private static final ListQuery.Shape ENROLLMENTS = new ListQuery.Shape(
            Map.ofEntries(Map.entry("recordNumber", "recordNumber"), Map.entry("academicYearId", "academicYearId"),
                    Map.entry("studyLevelId", "studyLevelId"), Map.entry("status", "status"),
                    Map.entry("enrollmentType", "enrollmentType"), Map.entry("enrollmentDate", "enrollmentDate"),
                    Map.entry("studentId", "student.id"), Map.entry("matricule", "student.matricule"),
                    Map.entry("studentName", "student.person.lastName")),
            List.of("student.matricule", "student.person.lastName", "student.person.firstName",
                    "student.person.nationalIdNumber"),
            Sort.by("student.person.lastName", "student.person.firstName"));

    StudentController(StudentService students, EnrollmentService enrollments, SanctionService sanctions,
            DocumentRequestService documentRequests, StudentRepository studentRepository,
            EnrollmentRepository enrollmentRepository) {
        this.studentRepository = studentRepository;
        this.enrollmentRepository = enrollmentRepository;
        this.students = students;
        this.enrollments = enrollments;
        this.sanctions = sanctions;
        this.documentRequests = documentRequests;
    }

    @GetMapping("/students")
    @PreAuthorize("@perm.can('Student', 'READ')")
    @Transactional(readOnly = true)
    Object search(@RequestParam Map<String, String> params) {
        return ListQuery.paged(params).answer(studentRepository, STUDENTS, StudentDto::from);
    }

    @GetMapping("/students/{id}")
    @PreAuthorize("@perm.can('Student', 'READ')")
    StudentDto get(@PathVariable UUID id) {
        return StudentDto.from(students.get(id));
    }

    @PostMapping("/students")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Student', 'CREATE')")
    StudentDto create(@Valid @RequestBody StudentRequest r) {
        return StudentDto.from(students.create(data(r)));
    }

    @PutMapping("/students/{id}")
    @PreAuthorize("@perm.can('Student', 'WRITE')")
    StudentDto update(@PathVariable UUID id, @Valid @RequestBody StudentRequest r) {
        return StudentDto.from(students.update(id, data(r)));
    }

    @PutMapping("/students/{id}/status")
    @PreAuthorize("@perm.can('Student', 'WRITE')")
    StudentDto changeStatus(@PathVariable UUID id, @Valid @RequestBody StatusRequest r) {
        return StudentDto.from(students.changeStatus(id, r.status()));
    }

    @GetMapping("/students/{id}/guardians")
    @PreAuthorize("@perm.can('StudentGuardian', 'READ')")
    List<GuardianLinkDto> guardians(@PathVariable UUID id) {
        return students.guardiansOf(id).stream().map(GuardianLinkDto::from).toList();
    }

    @PostMapping("/students/{id}/guardians")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Guardian', 'CREATE')")
    @Transactional
    GuardianLinkDto addGuardian(@PathVariable UUID id, @Valid @RequestBody NewGuardianRequest r) {
        var data = new GuardianData(r.person(), r.profession(), r.employer(), r.workPhone(), r.preferredLanguage(),
                r.smsOptIn());
        return GuardianLinkDto.from(students.addGuardian(id, data, r.kinshipCode(), r.primaryContact(),
                r.financialResponsible()));
    }

    @DeleteMapping("/students/{id}/guardians/{guardianId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@perm.can('Guardian', 'DELETE')")
    void removeGuardian(@PathVariable UUID id, @PathVariable UUID guardianId) {
        students.removeGuardian(id, guardianId);
    }

    @PutMapping("/students/{id}/guardians/{guardianId}")
    @PreAuthorize("@perm.can('Guardian', 'WRITE')")
    @Transactional
    GuardianLinkDto updateGuardian(@PathVariable UUID id, @PathVariable UUID guardianId,
            @Valid @RequestBody NewGuardianRequest r) {
        var data = new GuardianData(r.person(), r.profession(), r.employer(), r.workPhone(), r.preferredLanguage(),
                r.smsOptIn());
        return GuardianLinkDto.from(students.updateGuardian(id, guardianId, data, r.kinshipCode(), r.primaryContact(),
                r.financialResponsible()));
    }

    @GetMapping("/kinships")
    @PreAuthorize("@perm.can('Kinship', 'READ')")
    List<KinshipDto> kinships() {
        return students.kinships().stream().map(KinshipDto::from).toList();
    }

    @GetMapping("/enrollments")
    @PreAuthorize("@perm.can('Enrollment', 'READ')")
    @Transactional(readOnly = true)
    Object enrollmentsOfYear(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(enrollmentRepository, ENROLLMENTS, EnrollmentRowDto::from);
    }

    @GetMapping("/students/{id}/enrollments")
    @PreAuthorize("@perm.can('Enrollment', 'READ')")
    @Transactional(readOnly = true)
    List<EnrollmentDto> enrollments(@PathVariable UUID id) {
        return enrollments.enrollmentsOf(id).stream().map(EnrollmentDto::from).toList();
    }

    @PostMapping("/students/{id}/enrollments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Enrollment', 'CREATE')")
    @Transactional
    EnrollmentDto enroll(@PathVariable UUID id, @Valid @RequestBody EnrollRequest r) {
        return EnrollmentDto.from(
                enrollments.enroll(id, r.schoolClassId(), r.enrollmentType(), r.enrollmentDate(), r.repeating()));
    }

    @PostMapping("/enrollments/{enrollmentId}/change-class")
    @PreAuthorize("@perm.can('ClassAssignment', 'CREATE')")
    @Transactional
    EnrollmentDto changeClass(@PathVariable UUID enrollmentId, @Valid @RequestBody ChangeClassRequest r) {
        return EnrollmentDto.from(enrollments.changeClass(enrollmentId, r.schoolClassId(), r.date()));
    }

    @GetMapping("/students/{id}/sanctions")
    @PreAuthorize("@perm.can('Sanction', 'READ')")
    List<SanctionDto> sanctions(@PathVariable UUID id) {
        return sanctions.sanctionsOf(id).stream().map(SanctionDto::from).toList();
    }

    @PostMapping("/students/{id}/sanctions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Sanction', 'CREATE')")
    SanctionDto issueSanction(@PathVariable UUID id, @Valid @RequestBody SanctionRequest r) {
        return SanctionDto.from(sanctions.issue(id, r.sanctionType(), r.reason(), r.incidentDate(), r.startDate(),
                r.endDate(), r.notifyGuardians()));
    }

    @PutMapping("/sanctions/{id}")
    @PreAuthorize("@perm.can('Sanction', 'WRITE')")
    @Transactional
    SanctionDto updateSanction(@PathVariable UUID id, @Valid @RequestBody SanctionRequest r) {
        return SanctionDto.from(sanctions.update(id, r.sanctionType(), r.reason(), r.incidentDate(), r.startDate(),
                r.endDate()));
    }

    @GetMapping("/students/{id}/document-requests")
    @PreAuthorize("@perm.can('DocumentRequest', 'READ')")
    @Transactional(readOnly = true)
    List<DocumentRequestDto> documentRequests(@PathVariable UUID id) {
        return documentRequests.requestsOf(id).stream().map(DocumentRequestDto::from).toList();
    }

    private static StudentData data(StudentRequest r) {
        return new StudentData(r.person(), r.matricule(), r.admissionDate(), r.baccalaureateSection(),
                r.baccalaureateAverage(), r.baccalaureateYear(), r.previousInstitution());
    }
}
