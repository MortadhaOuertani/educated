package tn.tekup.unitek.stages.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import tn.tekup.unitek.shared.domain.PersonType;
import tn.tekup.unitek.shared.files.FileStorage;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.web.NotFoundException;
import tn.tekup.unitek.stages.domain.Internship;
import tn.tekup.unitek.stages.domain.InternshipDocumentType;
import tn.tekup.unitek.stages.service.DefenseService;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;
import tn.tekup.unitek.stages.web.StagesViews.CampaignDto;
import org.springframework.web.bind.annotation.PutMapping;
import tn.tekup.unitek.stages.service.InternshipService;
import tn.tekup.unitek.stages.service.InternshipService.CompanyData;
import tn.tekup.unitek.stages.service.InternshipService.InternshipData;
import tn.tekup.unitek.stages.service.InternshipService.SupervisorData;
import tn.tekup.unitek.stages.web.StagesViews.CompanyDto;
import tn.tekup.unitek.stages.web.StagesViews.InternshipDto;
import tn.tekup.unitek.stages.web.StagesViews.JuryDto;
import tn.tekup.unitek.stages.web.StagesViews.NatureDto;
import tn.tekup.unitek.stages.web.StagesViews.SessionDto;

/** Internships in the portals: students declare and follow theirs, teachers follow the ones they supervise. */
@Tag(name = "Portal - Internships", description = "Student internships and defense requests; teacher supervision and juries")
@RestController
class InternshipPortalController {

    record TeacherOption(UUID id, String name, boolean permanent) {
    }

    /**
     * What the student picks from: the kinds of internship, the request sessions open today for their niveau, the
     * companies, the teachers who can supervise (permanent or vacataire) and the defense sessions.
     */
    record InternshipOptions(List<NatureDto> natures, List<CompanyDto> companies, List<SessionDto> defenseSessions,
            List<CampaignDto> openCampaigns, List<TeacherOption> teachers, int yearNumber) {
    }

    record DeclareRequest(@NotNull UUID natureId, UUID companyId, CompanyData newCompany, SupervisorData supervisor,
            @NotBlank String title, String objectives, @NotNull LocalDate startDate, @NotNull LocalDate endDate,
            UUID academicSupervisorId) {
        InternshipData data() {
            return new InternshipData(natureId, companyId, newCompany, supervisor, title, objectives, startDate,
                    endDate, academicSupervisorId);
        }
    }

    record RefuseBody(@NotBlank String reason) {
    }

    record DefenseRequestBody(@NotNull UUID defenseSessionId) {
    }

    private final CurrentUserProvider currentUserProvider;
    private final InternshipService internships;
    private final DefenseService defenses;
    private final StagesViews views;
    private final FileStorage fileStorage;
    private final TeachingDirectory teaching;

    InternshipPortalController(CurrentUserProvider currentUserProvider, InternshipService internships,
            DefenseService defenses, StagesViews views, FileStorage fileStorage, TeachingDirectory teaching) {
        this.teaching = teaching;
        this.currentUserProvider = currentUserProvider;
        this.internships = internships;
        this.defenses = defenses;
        this.views = views;
        this.fileStorage = fileStorage;
    }

    /** What the student can pick from when declaring an internship or requesting a defense. */
    @GetMapping("/api/student/internship-options")
    @Transactional(readOnly = true)
    InternshipOptions options() {
        UUID studentId = studentId();
        List<TeacherOption> teachers = teaching.payTermsOfActiveTeachers().stream()
                .map(t -> new TeacherOption(t.teacherId(), t.fullName(), t.permanent()))
                .sorted(java.util.Comparator.comparing(TeacherOption::name)).toList();
        return new InternshipOptions(internships.natures().stream().map(NatureDto::from).toList(),
                internships.companies().stream().map(CompanyDto::from).toList(),
                defenses.sessions().stream().map(SessionDto::from).toList(),
                internships.openCampaignsFor(studentId).stream().map(c -> views.campaign(c, 0)).toList(), teachers,
                internships.yearNumberOfStudent(studentId));
    }

    @GetMapping("/api/student/internships")
    @Transactional(readOnly = true)
    List<InternshipDto> myInternships() {
        return internships.internshipsOf(studentId()).stream().map(i -> views.internship(i, true)).toList();
    }

    @PostMapping("/api/student/internships")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    InternshipDto declare(@Valid @RequestBody DeclareRequest r) {
        return views.internship(internships.declare(studentId(), r.data()), true);
    }

    /** The student changes their request while it waits for approval. */
    @PutMapping("/api/student/internships/{id}")
    @Transactional
    InternshipDto update(@PathVariable UUID id, @Valid @RequestBody DeclareRequest r) {
        return views.internship(internships.updateByStudent(myInternship(id), r.data()), true);
    }

    /** PFE: asks the academic supervisor for the authorization to defend. */
    @PostMapping("/api/student/internships/{id}/authorization-request")
    @Transactional
    InternshipDto requestAuthorization(@PathVariable UUID id) {
        return views.internship(internships.requestAuthorization(myInternship(id)), true);
    }

    /** Dépôt du rapport, de l'attestation ou de la convention (PDF/JPG/PNG, 20 MB). */
    @PostMapping(value = "/api/student/internships/{id}/documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    InternshipDto addDocument(@PathVariable UUID id, @RequestParam InternshipDocumentType documentType,
            @RequestParam MultipartFile file) {
        Internship internship = myInternship(id);
        UUID fileId = fileStorage.store(file, FileStorage.MAX_MESSAGE_ATTACHMENT_BYTES, FileStorage.DOCUMENT_TYPES);
        return views.internship(internships.addDocument(internship, documentType, fileId), true);
    }

    @PostMapping("/api/student/internships/{id}/defense-request")
    @Transactional
    InternshipDto requestDefense(@PathVariable UUID id, @Valid @RequestBody DefenseRequestBody r) {
        return views.internship(internships.requestDefense(myInternship(id), r.defenseSessionId()), true);
    }

    @GetMapping("/api/teacher/internships")
    @Transactional(readOnly = true)
    List<InternshipDto> supervised() {
        // The internships they supervise, and the requests the office handed to them.
        UUID teacherId = teacherId();
        java.util.Map<UUID, Internship> all = new java.util.LinkedHashMap<>();
        internships.assignedTo(teacherId).forEach(i -> all.put(i.getId(), i));
        internships.supervisedBy(teacherId).forEach(i -> all.putIfAbsent(i.getId(), i));
        return all.values().stream().map(i -> views.internship(i, false)).toList();
    }

    @PostMapping("/api/teacher/internships/{id}/approve")
    @Transactional
    InternshipDto approveAsTeacher(@PathVariable UUID id) {
        return views.internship(internships.approveAsTeacher(internships.internship(id), teacherId()), false);
    }

    @PostMapping("/api/teacher/internships/{id}/refuse")
    @Transactional
    InternshipDto refuseAsTeacher(@PathVariable UUID id, @Valid @RequestBody RefuseBody r) {
        return views.internship(internships.refuseAsTeacher(internships.internship(id), teacherId(), r.reason()),
                false);
    }

    @PostMapping("/api/teacher/internships/{id}/authorize-defense")
    @Transactional
    InternshipDto authorize(@PathVariable UUID id) {
        return views.internship(internships.authorizeBySupervisor(internships.internship(id), teacherId()), false);
    }

    /** Juries the teacher sits on, with the planned defenses. */
    @GetMapping("/api/teacher/juries")
    @Transactional(readOnly = true)
    List<JuryDto> myJuries() {
        return defenses.juriesWithMember(teacherId()).stream().map(views::jury).toList();
    }

    private Internship myInternship(UUID id) {
        Internship internship = internships.internship(id);
        if (!internship.getStudentId().equals(studentId())) {
            throw new NotFoundException("Internship", id);
        }
        return internship;
    }

    private UUID studentId() {
        return currentUserProvider.requirePerson(PersonType.STUDENT);
    }

    private UUID teacherId() {
        return currentUserProvider.requirePerson(PersonType.TEACHER);
    }
}
