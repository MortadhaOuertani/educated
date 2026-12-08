package tn.tekup.unitek.pedagogie.web;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.pedagogie.domain.MakeUpRequestRepository;
import tn.tekup.unitek.pedagogie.domain.StudyPlanRepository;
import tn.tekup.unitek.pedagogie.domain.SubjectRepository;
import tn.tekup.unitek.pedagogie.domain.TeacherGradeRepository;
import tn.tekup.unitek.pedagogie.domain.TeacherRepository;
import tn.tekup.unitek.pedagogie.domain.TeachingAssignmentRepository;
import tn.tekup.unitek.shared.web.ListQuery;
import org.springframework.data.domain.Sort;
import java.util.Map;
import tn.tekup.unitek.pedagogie.service.CatalogService;
import tn.tekup.unitek.pedagogie.service.CatalogService.AssessmentData;
import tn.tekup.unitek.pedagogie.service.CatalogService.PlanSubjectData;
import tn.tekup.unitek.pedagogie.service.CatalogService.StudyPlanData;
import tn.tekup.unitek.pedagogie.service.CatalogService.SubjectData;
import tn.tekup.unitek.pedagogie.service.CatalogService.SubjectRules;
import tn.tekup.unitek.pedagogie.service.CatalogService.UnitData;
import tn.tekup.unitek.pedagogie.service.MakeUpService;
import tn.tekup.unitek.pedagogie.service.TeachingService;
import tn.tekup.unitek.pedagogie.service.TeachingService.TeacherData;
import tn.tekup.unitek.pedagogie.service.TeachingService.Workload;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.AssignmentDto;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.AssignmentRequest;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.DecisionRequest;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.HoursRequest;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.MakeUpDto;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.StudyPlanDto;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.StudyPlanRequest;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.CopyPlansRequest;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.StudyPlanStatusRequest;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.SubjectDto;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.SubjectRequest;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.TeacherChangeRequest;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.TeacherDto;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.TeacherGradeDto;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.TeacherGradeRequest;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.TeacherRequest;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.NewUnitRequest;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.UnitEditRequest;
import tn.tekup.unitek.pedagogie.web.PedagogieDtos.UnitSubjectRequest;
import tn.tekup.unitek.shared.domain.LocalizedText;

/** Back-office screens of the Pédagogie module. */
@Tag(name = "Teaching (pedagogie)", description = "Subjects, study plans, teachers, assignments, make-up requests")
@RestController
@RequestMapping("/api/pedagogie")
class PedagogieController {

    private final CatalogService catalog;
    private final TeachingService teaching;
    private final MakeUpService makeUps;

    private final TeacherGradeRepository gradeRepository;
    private final SubjectRepository subjectRepository;
    private final StudyPlanRepository studyPlanRepository;
    private final TeacherRepository teacherRepository;
    private final TeachingAssignmentRepository assignmentRepository;
    private final MakeUpRequestRepository makeUpRepository;

    // What each list can be filtered and sorted on (query key -> entity field); q searches the listed fields.
    private static final Sort BY_CODE = Sort.by("code");
    private static final ListQuery.Shape GRADES = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "code", "code", "label", "label.fr", "hourlyRate", "hourlyRate",
                    "eveningHourlyRate", "eveningHourlyRate", "semesterHours", "semesterHours"),
            List.of("code", "label.fr"), BY_CODE);
    private static final ListQuery.Shape SUBJECTS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "code", "code", "name", "name.fr", "nature", "nature",
                    "teachingDomainId", "teachingDomainId", "defaultHours", "defaultHours",
                    "defaultCoefficient", "defaultCoefficient", "defaultCredits", "defaultCredits"),
            List.of("code", "name.fr", "reportLabel"), BY_CODE);
    private static final ListQuery.Shape STUDY_PLANS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "code", "code", "studyLevelId", "studyLevelId",
                    "semesterNumber", "semesterNumber", "status", "status", "academicYearId", "academicYearId"),
            List.of("code", "description"), BY_CODE);
    private static final ListQuery.Shape TEACHERS = new ListQuery.Shape(
            Map.ofEntries(Map.entry("recordNumber", "recordNumber"), Map.entry("lastName", "person.lastName"),
                    Map.entry("firstName", "person.firstName"), Map.entry("email", "person.email"),
                    Map.entry("employeeNumber", "employeeNumber"), Map.entry("employmentType", "employmentType"),
                    Map.entry("departmentId", "departmentId"), Map.entry("gradeId", "grade.id"),
                    Map.entry("grade", "grade.code"), Map.entry("hireDate", "hireDate")),
            List.of("person.lastName", "person.firstName", "person.email", "employeeNumber", "grade.code"),
            Sort.by("person.lastName", "person.firstName"));
    private static final ListQuery.Shape ASSIGNMENTS = new ListQuery.Shape(
            Map.ofEntries(Map.entry("recordNumber", "recordNumber"), Map.entry("schoolClassId", "schoolClassId"),
                    Map.entry("teacherId", "teacher.id"), Map.entry("academicYearId", "academicYearId"),
                    Map.entry("sessionType", "sessionType"), Map.entry("groupCode", "groupCode"),
                    Map.entry("subject", "studyPlanSubject.subject.code"),
                    Map.entry("teacher", "teacher.person.lastName"), Map.entry("plannedHours", "plannedHours")),
            List.of("studyPlanSubject.subject.code", "studyPlanSubject.subject.name.fr", "teacher.person.lastName",
                    "teacher.person.firstName", "groupCode"),
            Sort.by("recordNumber"));
    private static final ListQuery.Shape MAKE_UPS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "status", "status", "teacherId", "teacher.id",
                    "requestedDate", "requestedDate", "teacher", "teacher.person.lastName"),
            List.of("teacher.person.lastName", "teacher.person.firstName", "reason"),
            Sort.by(Sort.Direction.DESC, "createdAt"));

    PedagogieController(CatalogService catalog, TeachingService teaching, MakeUpService makeUps,
            TeacherGradeRepository gradeRepository, SubjectRepository subjectRepository,
            StudyPlanRepository studyPlanRepository, TeacherRepository teacherRepository,
            TeachingAssignmentRepository assignmentRepository, MakeUpRequestRepository makeUpRepository) {
        this.gradeRepository = gradeRepository;
        this.subjectRepository = subjectRepository;
        this.studyPlanRepository = studyPlanRepository;
        this.teacherRepository = teacherRepository;
        this.assignmentRepository = assignmentRepository;
        this.makeUpRepository = makeUpRepository;
        this.catalog = catalog;
        this.teaching = teaching;
        this.makeUps = makeUps;
    }

    @GetMapping("/teacher-grades")
    @PreAuthorize("@perm.can('TeacherGrade', 'READ')")
    @Transactional(readOnly = true)
    Object grades(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(gradeRepository, GRADES, TeacherGradeDto::from);
    }

    @PostMapping("/teacher-grades")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('TeacherGrade', 'CREATE')")
    TeacherGradeDto createGrade(@Valid @RequestBody TeacherGradeRequest r) {
        return TeacherGradeDto.from(catalog.createGrade(r.code().trim(), r.label(), gradeTerms(r)));
    }

    @PutMapping("/teacher-grades/{id}")
    @PreAuthorize("@perm.can('TeacherGrade', 'WRITE')")
    @Transactional
    TeacherGradeDto updateGrade(@PathVariable UUID id, @Valid @RequestBody TeacherGradeRequest r) {
        return TeacherGradeDto.from(catalog.updateGrade(id, r.code().trim(), r.label(), gradeTerms(r)));
    }

    private static CatalogService.GradeTerms gradeTerms(TeacherGradeRequest r) {
        return new CatalogService.GradeTerms(r.hourlyRate(), r.eveningHourlyRate(), r.supervisionRate(),
                r.studentsToSupervise(), r.semesterHours(), r.invigilationRate(), r.eveningInvigilationRate(),
                r.juryRate(), r.reporterRate());
    }

    @GetMapping("/subjects")
    @PreAuthorize("@perm.can('Subject', 'READ')")
    @Transactional(readOnly = true)
    Object subjects(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(subjectRepository, SUBJECTS, SubjectDto::from);
    }

    @PostMapping("/subjects")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Subject', 'CREATE')")
    @Transactional
    SubjectDto createSubject(@Valid @RequestBody SubjectRequest r) {
        var created = catalog.createSubject(subjectData(r));
        return SubjectDto.from(catalog.setDetails(created, subjectDetails(r)));
    }

    @PutMapping("/subjects/{id}")
    @PreAuthorize("@perm.can('Subject', 'WRITE')")
    @Transactional
    SubjectDto updateSubject(@PathVariable UUID id, @Valid @RequestBody SubjectRequest r) {
        return SubjectDto.from(catalog.updateSubject(id, subjectData(r), subjectDetails(r),
                r.active() == null || r.active()));
    }

    private static SubjectData subjectData(SubjectRequest r) {
        return new SubjectData(r.code().trim(), r.name(), r.description(), r.teachingDomainId(),
                r.defaultCoefficient(), r.defaultCredits());
    }

    private static CatalogService.SubjectDetails subjectDetails(SubjectRequest r) {
        return new CatalogService.SubjectDetails(r.reportLabel(), r.nature(), r.defaultHours());
    }

    @GetMapping("/study-plans")
    @PreAuthorize("@perm.can('StudyPlan', 'READ') or @perm.can('TeachingUnit', 'READ')"
            + " or @perm.can('StudyPlanSubject', 'READ')")
    @Transactional(readOnly = true)
    Object studyPlans(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(studyPlanRepository, STUDY_PLANS, StudyPlanDto::from);
    }

    @GetMapping("/study-plans/{id}")
    @PreAuthorize("@perm.can('StudyPlan', 'READ') or @perm.can('TeachingUnit', 'READ')"
            + " or @perm.can('StudyPlanSubject', 'READ')")
    @Transactional(readOnly = true)
    StudyPlanDto studyPlan(@PathVariable UUID id) {
        return StudyPlanDto.from(catalog.studyPlan(id));
    }

    @PostMapping("/study-plans")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('StudyPlan', 'CREATE')")
    @Transactional
    StudyPlanDto createStudyPlan(@Valid @RequestBody StudyPlanRequest r) {
        List<UnitData> units = r.units().stream().map(unit -> new UnitData(unit.code(), unit.name(),
                unit.coefficient(), unit.credits(), unit.subjects().stream().map(subject -> new PlanSubjectData(
                        subject.subjectId(), subject.coefficient(), subject.credits(), subject.lectureHours(),
                        subject.tutorialHours(), subject.labHours(), subject.projectHours(),
                        subject.assessments() == null ? List.of() : subject.assessments().stream()
                                .map(a -> new AssessmentData(a.assessmentType(), a.weightPercent(), a.maxScore()))
                                .toList()))
                        .toList()))
                .toList();
        return StudyPlanDto.from(catalog.createStudyPlan(new StudyPlanData(r.code(), r.description(),
                r.studyLevelId(), r.semesterNumber(), r.academicYearId(), units)));
    }

    @PostMapping("/study-plans/copy")
    @PreAuthorize("@perm.can('StudyPlan', 'CREATE')")
    @Transactional
    @Operation(summary = "Copy the study plans of one academic year into another (levels already planned are kept)")
    CatalogService.CopyResult copyPlans(@Valid @RequestBody CopyPlansRequest r) {
        return catalog.copyPlans(r.fromYearId(), r.toYearId());
    }

    @PutMapping("/study-plans/{id}/subjects/{planSubjectId}/hours")
    @PreAuthorize("@perm.can('StudyPlanSubject', 'WRITE')")
    @Transactional
    @Operation(summary = "Change the hour volume of a subject of a study plan (cours, TD, TP, projet)")
    StudyPlanDto changeHours(@PathVariable UUID id, @PathVariable UUID planSubjectId, @Valid @RequestBody HoursRequest r) {
        return StudyPlanDto.from(catalog.changeHours(id, planSubjectId, r.lectureHours(), r.tutorialHours(),
                r.labHours(), r.projectHours()));
    }

    @PutMapping("/study-plans/{id}/status")
    @PreAuthorize("@perm.can('StudyPlan', 'WRITE')")
    @Transactional
    StudyPlanDto changeStudyPlanStatus(@PathVariable UUID id, @Valid @RequestBody StudyPlanStatusRequest r) {
        return StudyPlanDto.from(catalog.changeStatus(id, r.status()));
    }

    @PostMapping("/study-plans/{id}/units")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('TeachingUnit', 'CREATE')")
    @Transactional
    @Operation(summary = "Add an empty teaching unit at the end of a study plan")
    StudyPlanDto addUnit(@PathVariable UUID id, @Valid @RequestBody UnitEditRequest r) {
        return StudyPlanDto.from(catalog.addUnit(id, new UnitData(r.code().trim(), LocalizedText.of(r.name().trim()),
                r.coefficient(), r.credits(), List.of())));
    }

    @PostMapping("/units")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('TeachingUnit', 'CREATE')")
    @Transactional
    @Operation(summary = "Add an empty teaching unit to a level and semester (its study plan is made if missing)")
    StudyPlanDto addUnitToLevel(@Valid @RequestBody NewUnitRequest r) {
        UnitEditRequest u = r.unit();
        return StudyPlanDto.from(catalog.addUnit(r.studyLevelId(), r.semesterNumber(), r.academicYearId(),
                new UnitData(u.code().trim(),
                LocalizedText.of(u.name().trim()), u.coefficient(), u.credits(), List.of())));
    }

    @PutMapping("/units/{unitId}")
    @PreAuthorize("@perm.can('TeachingUnit', 'WRITE')")
    @Transactional
    StudyPlanDto updateUnit(@PathVariable UUID unitId, @Valid @RequestBody UnitEditRequest r) {
        return StudyPlanDto.from(catalog.updateUnit(unitId, r.code().trim(), LocalizedText.of(r.name().trim()),
                r.coefficient(), r.credits()));
    }

    @PostMapping("/units/{unitId}/subjects")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('StudyPlanSubject', 'CREATE')")
    @Transactional
    @Operation(summary = "Put a subject in a teaching unit")
    StudyPlanDto addUnitSubject(@PathVariable UUID unitId, @Valid @RequestBody UnitSubjectRequest r) {
        return StudyPlanDto.from(catalog.addUnitSubject(unitId, planSubjectData(r), rules(r)));
    }

    @PutMapping("/unit-subjects/{planSubjectId}")
    @PreAuthorize("@perm.can('StudyPlanSubject', 'WRITE')")
    @Transactional
    StudyPlanDto updateUnitSubject(@PathVariable UUID planSubjectId, @Valid @RequestBody UnitSubjectRequest r) {
        return StudyPlanDto.from(catalog.updateUnitSubject(planSubjectId, planSubjectData(r), rules(r)));
    }

    private static PlanSubjectData planSubjectData(UnitSubjectRequest r) {
        return new PlanSubjectData(r.subjectId(), r.coefficient(), r.credits(), r.lectureHours(), r.tutorialHours(),
                r.labHours(), r.projectHours(), r.assessments() == null ? List.of() : r.assessments().stream()
                        .map(a -> new AssessmentData(a.assessmentType(), a.weightPercent(), a.maxScore())).toList());
    }

    private static SubjectRules rules(UnitSubjectRequest r) {
        return new SubjectRules(r.eliminatoryMark(), r.deferred(), r.deferredSemester(), r.optional(),
                r.reportOrder(), r.reportLabel(), r.optionalGroup(), r.noGrade(), r.internship(), r.maxStudents(),
                r.excludedBeforeInternship(), r.ignoreIfNoGrade(), r.hiddenInReport(), r.rhythm());
    }

    @GetMapping("/teachers")
    @PreAuthorize("@perm.can('Teacher', 'READ')")
    @Transactional(readOnly = true)
    Object teachers(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(teacherRepository, TEACHERS, TeacherDto::from);
    }

    @GetMapping("/teachers/{id}")
    @PreAuthorize("@perm.can('Teacher', 'READ')")
    @Transactional(readOnly = true)
    TeacherDto teacher(@PathVariable UUID id) {
        return TeacherDto.from(teaching.teacher(id));
    }

    @PostMapping("/teachers")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Teacher', 'CREATE')")
    @Transactional
    TeacherDto createTeacher(@Valid @RequestBody TeacherRequest r) {
        return TeacherDto.from(teaching.setDepartment(teaching.createTeacher(new TeacherData(r.person(),
                r.employeeNumber(), r.gradeCode(), r.employmentType(), r.hireDate(), r.hourlyRate(), r.statutoryHours(),
                r.maxWeeklyHours(), r.permanentSince()),
                new TeachingService.TeacherTerms(r.eveningHourlyRate(), r.supervisionRate(), r.studentsToSupervise(),
                        r.semesterHours())), r.departmentId()));
    }

    @PutMapping("/teachers/{id}")
    @PreAuthorize("@perm.can('Teacher', 'WRITE')")
    @Transactional
    TeacherDto updateTeacher(@PathVariable UUID id, @Valid @RequestBody TeacherRequest r) {
        return TeacherDto.from(teaching.setDepartment(teaching.updateTeacher(id, new TeacherData(r.person(),
                r.employeeNumber(), r.gradeCode(), r.employmentType(), r.hireDate(), r.hourlyRate(), r.statutoryHours(),
                r.maxWeeklyHours(), r.permanentSince()),
                new TeachingService.TeacherTerms(r.eveningHourlyRate(), r.supervisionRate(), r.studentsToSupervise(),
                        r.semesterHours())), r.departmentId()));
    }

    @GetMapping("/teachers/{id}/workload")
    @PreAuthorize("@perm.can('TeacherWorkload', 'READ')")
    Workload workload(@PathVariable UUID id, @RequestParam UUID academicYearId) {
        return teaching.workload(id, academicYearId);
    }

    @GetMapping("/assignments")
    @PreAuthorize("@perm.can('TeachingAssignment', 'READ')")
    @Transactional(readOnly = true)
    Object assignments(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(assignmentRepository, ASSIGNMENTS, AssignmentDto::from);
    }

    @PostMapping("/assignments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('TeachingAssignment', 'CREATE')")
    @Transactional
    AssignmentDto createAssignment(@Valid @RequestBody AssignmentRequest r) {
        var created = teaching.createAssignment(r.studyPlanSubjectId(), r.schoolClassId(), r.sessionType(),
                r.plannedHours(), r.teacherId());
        // A new assignment has no session yet: only its dates and group are kept.
        return AssignmentDto.from(teaching.assignTeacher(created.getId(), r.teacherId(), r.startDate(), r.endDate(),
                r.groupCode(), false));
    }

    @PutMapping("/assignments/{id}/teacher")
    @PreAuthorize("@perm.can('TeachingAssignment', 'WRITE')")
    @Transactional
    AssignmentDto changeTeacher(@PathVariable UUID id, @Valid @RequestBody TeacherChangeRequest r) {
        return AssignmentDto.from(teaching.assignTeacher(id, r.teacherId(), r.startDate(), r.endDate(), r.groupCode(),
                r.allSessions()));
    }

    @GetMapping("/make-up-requests")
    @PreAuthorize("@perm.can('MakeUpRequest', 'READ')")
    @Transactional(readOnly = true)
    Object makeUpRequests(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(makeUpRepository, MAKE_UPS, MakeUpDto::from);
    }

    @PatchMapping("/make-up-requests/{id}")
    @PreAuthorize("@perm.can('MakeUpRequest', 'WRITE')")
    @Transactional
    MakeUpDto decide(@PathVariable UUID id, @Valid @RequestBody DecisionRequest r) {
        return MakeUpDto.from(makeUps.decide(id, r.status()));
    }
}
