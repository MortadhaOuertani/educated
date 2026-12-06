package tn.tekup.unitek.scolarite.web;

import tn.tekup.unitek.scolarite.domain.Student;
import tn.tekup.unitek.scolarite.domain.EnrollmentStatus;
import tn.tekup.unitek.scolarite.domain.Enrollment;
import tn.tekup.unitek.scolarite.domain.ClassAssignment;
import org.springframework.data.jpa.domain.Specification;
import java.util.Locale;
import java.util.Arrays;
import java.util.ArrayList;
import jakarta.persistence.criteria.Subquery;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Predicate;
import org.springframework.web.bind.annotation.DeleteMapping;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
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
                    Map.entry("baccalaureateYear", "baccalaureateYear"), Map.entry("gender", "person.gender"),
                    Map.entry("birthDate", "person.birthDate"), Map.entry("nationality", "person.nationality")),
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
        return ListQuery.paged(params).answer(studentRepository, STUDENTS, StudentDto::from, studentFilters(params));
    }

    /**
     * The filters on a student's schooling, through their enrollments: yearId, levelIds (comma-separated: one level,
     * or every level of a programme), classId (in this class now), assigned (true: in a class now, false: enrolled
     * but in no class); and phone (phone or mobile contains). A sub-query, so a student shows once.
     */
    private static Specification<Student> studentFilters(Map<String, String> params) {
        String yearId = blankToNull(params.get("yearId"));
        String levelIds = blankToNull(params.get("levelIds"));
        String classId = blankToNull(params.get("classId"));
        String assigned = blankToNull(params.get("assigned"));
        String phone = blankToNull(params.get("phone"));
        return (root, query, cb) -> {
            List<Predicate> all = new ArrayList<>();
            if (yearId != null || levelIds != null || classId != null || assigned != null) {
                Subquery<UUID> enrolled = query.subquery(UUID.class);
                Root<Enrollment> e = enrolled.from(Enrollment.class);
                List<Predicate> on = new ArrayList<>();
                on.add(cb.equal(e.get("student"), root));
                on.add(e.get("status").in(EnrollmentStatus.PENDING, EnrollmentStatus.ENROLLED));
                if (yearId != null) {
                    on.add(cb.equal(e.get("academicYearId"), UUID.fromString(yearId)));
                }
                if (levelIds != null) {
                    on.add(e.get("studyLevelId").in(Arrays.stream(levelIds.split(",")).map(String::trim)
                            .filter(id -> !id.isEmpty()).map(UUID::fromString).toList()));
                }
                if (classId != null || assigned != null) {
                    Subquery<UUID> placed = enrolled.subquery(UUID.class);
                    Root<ClassAssignment> a = placed.from(ClassAssignment.class);
                    List<Predicate> in = new ArrayList<>(List.of(cb.equal(a.get("enrollment"), e),
                            cb.isNull(a.get("endDate"))));
                    if (classId != null) {
                        in.add(cb.equal(a.get("schoolClassId"), UUID.fromString(classId)));
                    }
                    placed.select(a.get("id")).where(in.toArray(Predicate[]::new));
                    on.add(classId != null || Boolean.parseBoolean(assigned) ? cb.exists(placed)
                            : cb.not(cb.exists(placed)));
                }
                enrolled.select(e.get("id")).where(on.toArray(Predicate[]::new));
                all.add(cb.exists(enrolled));
            }
            if (phone != null) {
                String like = "%" + phone.replace(" ", "").toLowerCase(Locale.ROOT) + "%";
                all.add(cb.or(
                        cb.like(cb.function("replace", String.class, root.get("person").get("phone"), cb.literal(" "),
                                cb.literal("")), like),
                        cb.like(cb.function("replace", String.class, root.get("person").get("mobile"), cb.literal(" "),
                                cb.literal("")), like)));
            }
            return cb.and(all.toArray(Predicate[]::new));
        };
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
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

    record GroupsRequest(@NotNull Map<UUID, String> groups) {
    }

    /** Puts students of a class into groups: enrollment id → group code (empty: no group). */
    @PutMapping("/school-classes/{classId}/groups")
    @PreAuthorize("@perm.can('ClassAssignment', 'CREATE')")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void setGroups(@PathVariable UUID classId, @Valid @RequestBody GroupsRequest r) {
        enrollments.setGroups(classId, r.groups());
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
