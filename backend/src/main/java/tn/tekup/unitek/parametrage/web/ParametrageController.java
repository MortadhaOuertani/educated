package tn.tekup.unitek.parametrage.web;

import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.http.MediaType;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.EstablishmentRequest;
import tn.tekup.unitek.shared.web.NotFoundException;
import tn.tekup.unitek.shared.tenant.TenantContext;
import tn.tekup.unitek.shared.files.FileStorage;
import tn.tekup.unitek.shared.domain.LocalizedText;
import tn.tekup.unitek.parametrage.domain.Establishment;
import java.time.Duration;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Sort;
import java.util.UUID;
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
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.parametrage.domain.CycleRepository;
import tn.tekup.unitek.parametrage.domain.DiplomaRepository;
import tn.tekup.unitek.parametrage.domain.EstablishmentRepository;
import tn.tekup.unitek.parametrage.domain.ProgramRepository;
import tn.tekup.unitek.parametrage.domain.SchoolClassRepository;
import tn.tekup.unitek.parametrage.domain.SpecializationRepository;
import tn.tekup.unitek.parametrage.domain.StudyLevelRepository;
import tn.tekup.unitek.parametrage.domain.FeatureToggleRepository;
import tn.tekup.unitek.parametrage.domain.Portal;
import tn.tekup.unitek.parametrage.service.AcademicYearService;
import tn.tekup.unitek.parametrage.service.StructureService;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.AcademicYearDto;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.CycleDto;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.RoomDto;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.RoomRequest;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.DiplomaDto;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.DiplomaRequest;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.SpecializationDto;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.SpecializationRequest;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.EstablishmentDto;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.FeatureToggleDto;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.NewAcademicYearRequest;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.NewCycleRequest;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.NewProgramRequest;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.NewStudyLevelRequest;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.ProgramDto;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.SchoolClassDto;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.SchoolClassRequest;
import tn.tekup.unitek.parametrage.web.ParametrageDtos.StudyLevelDto;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.security.TenantAccess;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.ListQuery;

@Tag(name = "Settings (parametrage)", description = "Establishments, academic years, cycles, programs, levels, classes, rooms, feature switches")
@RestController
@RequestMapping("/api/parametrage")
class ParametrageController {

    private static final long MAX_LOGO_BYTES = 2L * 1024 * 1024;

    /** Long enough for a day of work: the portals read the link once, when they open. */
    private static final Duration LOGO_LINK = Duration.ofHours(12);

    private final FileStorage files;
    private final AcademicYearService academicYearService;
    private final StructureService structureService;
    private final EstablishmentRepository establishments;
    private final FeatureToggleRepository featureToggles;
    private final CurrentUserProvider currentUserProvider;
    private final TenantAccess tenantAccess;
    private final ParametrageDirectory directory;
    private final DiplomaRepository diplomaRepository;
    private final ProgramRepository programRepository;
    private final SpecializationRepository specializationRepository;
    private final StudyLevelRepository studyLevelRepository;
    private final CycleRepository cycleRepository;
    private final SchoolClassRepository schoolClassRepository;
    private final tn.tekup.unitek.parametrage.domain.DepartmentRepository departmentRepository;
    private final tn.tekup.unitek.parametrage.service.DepartmentService departmentService;

    // What each list can be filtered and sorted on (query key -> entity field); q searches the listed fields.
    private static final Sort BY_CODE = Sort.by("code");
    private static final ListQuery.Shape DIPLOMAS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "code", "code", "name", "name"), List.of("code", "name"), BY_CODE);
    private static final ListQuery.Shape DEPARTMENTS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "code", "code", "name", "name.fr"), List.of("code", "name.fr"),
            BY_CODE);
    private static final ListQuery.Shape CYCLES = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "code", "code", "name", "name.fr", "durationYears", "durationYears"),
            List.of("code", "name.fr"), BY_CODE);
    private static final ListQuery.Shape PROGRAMS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "code", "code", "name", "name.fr", "diplomaId", "diploma.id",
                    "diploma", "diploma.name", "active", "active"),
            List.of("code", "name.fr", "diploma.name"), BY_CODE);
    private static final ListQuery.Shape SPECIALIZATIONS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "code", "code", "name", "name.fr", "programId", "program.id",
                    "program", "program.code", "active", "active"),
            List.of("code", "name.fr", "program.code"), BY_CODE);
    private static final ListQuery.Shape STUDY_LEVELS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "code", "code", "name", "name.fr", "yearOfStudy", "yearOfStudy",
                    "rhythm", "rhythm", "programId", "program.id", "cycleId", "cycle.id",
                    "specializationId", "specialization.id", "program", "program.code"),
            List.of("code", "name.fr", "program.code", "specialization.code"), BY_CODE);
    private static final ListQuery.Shape SCHOOL_CLASSES = new ListQuery.Shape(
            Map.ofEntries(Map.entry("recordNumber", "recordNumber"), Map.entry("code", "code"),
                    Map.entry("name", "name"), Map.entry("capacity", "capacity"), Map.entry("active", "active"),
                    Map.entry("academicYearId", "academicYear.id"), Map.entry("studyLevelId", "studyLevel.id"),
                    Map.entry("level", "studyLevel.code"), Map.entry("siteId", "site.id"),
                    Map.entry("headTeacherId", "headTeacherId"), Map.entry("externalId", "externalId")),
            List.of("code", "name", "studyLevel.code", "externalId"), BY_CODE);

    ParametrageController(AcademicYearService academicYearService, StructureService structureService,
            EstablishmentRepository establishments, FeatureToggleRepository featureToggles,
            CurrentUserProvider currentUserProvider, TenantAccess tenantAccess, ParametrageDirectory directory,
            DiplomaRepository diplomaRepository, ProgramRepository programRepository,
            SpecializationRepository specializationRepository, StudyLevelRepository studyLevelRepository,
            CycleRepository cycleRepository, SchoolClassRepository schoolClassRepository, FileStorage files,
            tn.tekup.unitek.parametrage.domain.DepartmentRepository departmentRepository,
            tn.tekup.unitek.parametrage.service.DepartmentService departmentService) {
        this.files = files;
        this.departmentRepository = departmentRepository;
        this.departmentService = departmentService;
        this.diplomaRepository = diplomaRepository;
        this.programRepository = programRepository;
        this.specializationRepository = specializationRepository;
        this.studyLevelRepository = studyLevelRepository;
        this.cycleRepository = cycleRepository;
        this.schoolClassRepository = schoolClassRepository;
        this.academicYearService = academicYearService;
        this.structureService = structureService;
        this.establishments = establishments;
        this.featureToggles = featureToggles;
        this.currentUserProvider = currentUserProvider;
        this.tenantAccess = tenantAccess;
        this.directory = directory;
    }

    /** Establishments the signed-in user may switch to (header selector). */
    @GetMapping("/establishments")
    List<EstablishmentDto> myEstablishments() {
        var ids = tenantAccess.accessibleEstablishments(currentUserProvider.require());
        return establishments.findAllById(ids).stream()
                .sorted(Comparator.comparing(e -> e.getCode()))
                .map(this::establishmentDto)
                .toList();
    }

    /** The establishment signed in to: its name, contacts and logo, shown in every portal. */
    @PutMapping("/establishment")
    @PreAuthorize("@perm.can('Establishment', 'WRITE')")
    @Transactional
    EstablishmentDto updateEstablishment(@Valid @RequestBody EstablishmentRequest r) {
        Establishment e = currentEstablishment();
        e.setName(new LocalizedText(r.name().trim(), e.getName().en(), e.getName().ar()));
        e.setLegalName(r.legalName());
        e.setEmail(r.email());
        e.setPhone(r.phone());
        e.setWebsite(r.website());
        return establishmentDto(e);
    }

    @PostMapping(value = "/establishment/logo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("@perm.can('Establishment', 'WRITE')")
    @Transactional
    EstablishmentDto setLogo(@RequestParam MultipartFile file) {
        Establishment e = currentEstablishment();
        e.setLogoFileId(files.store(file, MAX_LOGO_BYTES, FileStorage.IMAGE_TYPES));
        return establishmentDto(e);
    }

    @DeleteMapping("/establishment/logo")
    @PreAuthorize("@perm.can('Establishment', 'WRITE')")
    @Transactional
    EstablishmentDto removeLogo() {
        Establishment e = currentEstablishment();
        e.setLogoFileId(null);
        return establishmentDto(e);
    }

    private Establishment currentEstablishment() {
        UUID id = TenantContext.requireEstablishment();
        return establishments.findById(id).orElseThrow(() -> new NotFoundException("Establishment", id));
    }

    private EstablishmentDto establishmentDto(Establishment e) {
        String logo = e.getLogoFileId() == null ? null
                : files.imageUrl(e.getLogoFileId(), LOGO_LINK).orElse(null);
        return EstablishmentDto.from(e, logo);
    }

    @GetMapping("/academic-years")
    @PreAuthorize("@perm.can('AcademicYear', 'READ')")
    @Transactional(readOnly = true)
    List<AcademicYearDto> academicYears() {
        return academicYearService.list().stream().map(AcademicYearDto::from).toList();
    }

    @PostMapping("/academic-years")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('AcademicYear', 'CREATE')")
    @Transactional
    AcademicYearDto createAcademicYear(@Valid @RequestBody NewAcademicYearRequest request) {
        var periods = request.periods() == null ? List.<AcademicYearService.NewPeriod>of()
                : request.periods().stream()
                        .map(p -> new AcademicYearService.NewPeriod(p.code(), p.name(), p.startDate(), p.endDate()))
                        .toList();
        return AcademicYearDto.from(
                academicYearService.create(request.code(), request.startDate(), request.endDate(), periods));
    }

    @PutMapping("/academic-years/{id}")
    @PreAuthorize("@perm.can('AcademicYear', 'WRITE')")
    @Transactional
    AcademicYearDto updateAcademicYear(@PathVariable UUID id, @Valid @RequestBody NewAcademicYearRequest request) {
        var periods = request.periods() == null ? List.<AcademicYearService.NewPeriod>of()
                : request.periods().stream()
                        .map(p -> new AcademicYearService.NewPeriod(p.code(), p.name(), p.startDate(), p.endDate()))
                        .toList();
        return AcademicYearDto.from(
                academicYearService.update(id, request.code(), request.startDate(), request.endDate(), periods));
    }

    @PutMapping("/cycles/{id}")
    @PreAuthorize("@perm.can('Cycle', 'WRITE')")
    CycleDto updateCycle(@PathVariable UUID id, @Valid @RequestBody NewCycleRequest r) {
        return CycleDto.from(structureService.updateCycle(id, r.code(), r.name(), r.durationYears()));
    }

    @PostMapping("/rooms")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Room', 'CREATE')")
    RoomDto createRoom(@Valid @RequestBody RoomRequest r) {
        return RoomDto.from(structureService.createRoom(roomData(r)));
    }

    @PutMapping("/rooms/{id}")
    @PreAuthorize("@perm.can('Room', 'WRITE')")
    RoomDto updateRoom(@PathVariable UUID id, @Valid @RequestBody RoomRequest r) {
        return RoomDto.from(structureService.updateRoom(id, roomData(r)));
    }

    private static StructureService.RoomData roomData(RoomRequest r) {
        return new StructureService.RoomData(r.code(), r.name(), r.capacity(), r.roomType(), r.floor(), r.equipment(),
                r.active());
    }

    @PostMapping("/academic-years/{id}/open")
    @PreAuthorize("@perm.can('AcademicYear', 'WRITE')")
    @Transactional
    AcademicYearDto openAcademicYear(@PathVariable UUID id) {
        return AcademicYearDto.from(academicYearService.open(id));
    }

    @GetMapping("/cycles")
    @PreAuthorize("@perm.can('Cycle', 'READ')")
    @Transactional(readOnly = true)
    Object cycles(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(cycleRepository, CYCLES, CycleDto::from);
    }

    @PostMapping("/cycles")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Cycle', 'CREATE')")
    CycleDto createCycle(@Valid @RequestBody NewCycleRequest request) {
        return CycleDto.from(structureService.createCycle(request.code(), request.name(), request.durationYears()));
    }

    @GetMapping("/programs")
    @PreAuthorize("@perm.can('Program', 'READ')")
    @Transactional(readOnly = true)
    Object programs(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(programRepository, PROGRAMS, ProgramDto::from);
    }

    @PostMapping("/programs")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Program', 'CREATE')")
    ProgramDto createProgram(@Valid @RequestBody NewProgramRequest request) {
        return ProgramDto.from(structureService.createProgram(request.code(), request.name(), request.diplomaId()));
    }

    @PutMapping("/programs/{id}")
    @PreAuthorize("@perm.can('Program', 'WRITE')")
    ProgramDto updateProgram(@PathVariable UUID id, @Valid @RequestBody NewProgramRequest r) {
        return ProgramDto.from(structureService.updateProgram(id, r.code(), r.name(), r.diplomaId()));
    }

    /** Read by the teacher form and the meetings too. */
    @GetMapping("/departments")
    @PreAuthorize("@perm.can('Department', 'READ') or @perm.can('Teacher', 'READ') or @perm.can('Meeting', 'READ')")
    @Transactional(readOnly = true)
    Object departments(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(departmentRepository, DEPARTMENTS, ParametrageDtos.DepartmentDto::from);
    }

    @PostMapping("/departments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Department', 'CREATE')")
    ParametrageDtos.DepartmentDto createDepartment(@Valid @RequestBody ParametrageDtos.DepartmentRequest r) {
        return ParametrageDtos.DepartmentDto.from(departmentService.create(r.code(), r.name()));
    }

    @PutMapping("/departments/{id}")
    @PreAuthorize("@perm.can('Department', 'WRITE')")
    ParametrageDtos.DepartmentDto updateDepartment(@PathVariable UUID id,
            @Valid @RequestBody ParametrageDtos.DepartmentRequest r) {
        return ParametrageDtos.DepartmentDto.from(departmentService.update(id, r.code(), r.name()));
    }

    @GetMapping("/diplomas")
    @PreAuthorize("@perm.can('Diploma', 'READ')")
    @Transactional(readOnly = true)
    Object diplomas(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(diplomaRepository, DIPLOMAS, DiplomaDto::from);
    }

    @PostMapping("/diplomas")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Diploma', 'CREATE')")
    DiplomaDto createDiploma(@Valid @RequestBody DiplomaRequest r) {
        return DiplomaDto.from(structureService.createDiploma(r.code(), r.name()));
    }

    @PutMapping("/diplomas/{id}")
    @PreAuthorize("@perm.can('Diploma', 'WRITE')")
    DiplomaDto updateDiploma(@PathVariable UUID id, @Valid @RequestBody DiplomaRequest r) {
        return DiplomaDto.from(structureService.updateDiploma(id, r.code(), r.name()));
    }

    @GetMapping("/specializations")
    @PreAuthorize("@perm.can('Specialization', 'READ')")
    @Transactional(readOnly = true)
    Object specializations(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(specializationRepository, SPECIALIZATIONS, SpecializationDto::from);
    }

    @PostMapping("/specializations")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Specialization', 'CREATE')")
    SpecializationDto createSpecialization(@Valid @RequestBody SpecializationRequest r) {
        return SpecializationDto.from(structureService.createSpecialization(r.code(), r.name(), r.programId()));
    }

    @PutMapping("/specializations/{id}")
    @PreAuthorize("@perm.can('Specialization', 'WRITE')")
    SpecializationDto updateSpecialization(@PathVariable UUID id, @Valid @RequestBody SpecializationRequest r) {
        return SpecializationDto.from(structureService.updateSpecialization(id, r.code(), r.name(), r.programId(),
                r.active() == null || r.active()));
    }

    @GetMapping("/study-levels")
    @PreAuthorize("@perm.can('StudyLevel', 'READ')")
    @Transactional(readOnly = true)
    Object studyLevels(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(studyLevelRepository, STUDY_LEVELS, StudyLevelDto::from);
    }

    @PostMapping("/study-levels")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('StudyLevel', 'CREATE')")
    StudyLevelDto createStudyLevel(@Valid @RequestBody NewStudyLevelRequest r) {
        return StudyLevelDto.from(structureService.createStudyLevel(r.code(), r.name(), r.yearOfStudy(), r.rhythm(),
                r.programId(), r.cycleId(), r.specializationId()));
    }

    @PutMapping("/study-levels/{id}")
    @PreAuthorize("@perm.can('StudyLevel', 'WRITE')")
    StudyLevelDto updateStudyLevel(@PathVariable UUID id, @Valid @RequestBody NewStudyLevelRequest r) {
        return StudyLevelDto.from(structureService.updateStudyLevel(id, r.code(), r.name(), r.yearOfStudy(), r.rhythm(),
                r.programId(), r.cycleId(), r.specializationId()));
    }

    @GetMapping("/school-classes")
    @PreAuthorize("@perm.can('SchoolClass', 'READ')")
    @Transactional(readOnly = true)
    Object schoolClasses(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(schoolClassRepository, SCHOOL_CLASSES, SchoolClassDto::from);
    }

    @PostMapping("/school-classes")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('SchoolClass', 'CREATE')")
    @Transactional
    SchoolClassDto createSchoolClass(@Valid @RequestBody SchoolClassRequest r) {
        if (r.studyLevelId() == null || r.academicYearId() == null) {
            throw new BusinessRuleException("schoolClass.required", "Study level and academic year are required.");
        }
        var created = structureService.createSchoolClass(r.code(), r.name(), r.capacity(), r.studyLevelId(),
                r.academicYearId(), r.siteId());
        return SchoolClassDto.from(structureService.setDetails(created.getId(), r.details()));
    }

    @PutMapping("/school-classes/{id}")
    @PreAuthorize("@perm.can('SchoolClass', 'WRITE')")
    @Transactional
    SchoolClassDto updateSchoolClass(@PathVariable UUID id, @Valid @RequestBody SchoolClassRequest r) {
        structureService.updateSchoolClass(id, r.code(), r.name(), r.capacity(), r.siteId());
        return SchoolClassDto.from(structureService.setDetails(id, r.details()));
    }

    @GetMapping("/school-classes/{id}")
    @PreAuthorize("@perm.can('SchoolClass', 'READ')")
    @Transactional(readOnly = true)
    SchoolClassDto schoolClass(@PathVariable UUID id) {
        return SchoolClassDto.from(structureService.schoolClass(id));
    }

    /** Which portal sections are switched off (e.g. the student Paiements section). Any signed-in user. */
    @GetMapping("/feature-toggles")
    List<FeatureToggleDto> featureToggles(@RequestParam Portal portal) {
        return featureToggles.findAllByPortal(portal).stream().map(FeatureToggleDto::from).toList();
    }

    @GetMapping("/rooms")
    @PreAuthorize("@perm.can('Room', 'READ')")
    List<RoomDto> rooms() {
        return structureService.rooms().stream().map(RoomDto::from).toList();
    }
}
