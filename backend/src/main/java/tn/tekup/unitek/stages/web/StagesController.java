package tn.tekup.unitek.stages.web;

import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Sort;
import tn.tekup.unitek.shared.web.ListQuery;
import tn.tekup.unitek.stages.domain.CompanyRepository;
import tn.tekup.unitek.stages.domain.DefenseSessionRepository;
import tn.tekup.unitek.stages.domain.InternshipNatureRepository;
import tn.tekup.unitek.stages.domain.InternshipRepository;
import tn.tekup.unitek.stages.domain.JuryRepository;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.multipart.MultipartFile;
import tn.tekup.unitek.shared.files.FileStorage;
import tn.tekup.unitek.stages.domain.Internship;
import tn.tekup.unitek.stages.domain.InternshipDocumentType;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.shared.domain.Address;
import tn.tekup.unitek.stages.domain.InternshipStatus;
import tn.tekup.unitek.stages.domain.JuryRole;
import tn.tekup.unitek.stages.service.DefenseService;
import tn.tekup.unitek.stages.service.DefenseService.MemberData;
import tn.tekup.unitek.stages.service.DefenseService.SessionData;
import tn.tekup.unitek.stages.service.InternshipService.CampaignData;
import tn.tekup.unitek.stages.service.InternshipService.InternshipData;
import tn.tekup.unitek.stages.service.InternshipService.SupervisorData;
import tn.tekup.unitek.stages.web.StagesViews.CampaignDto;
import tn.tekup.unitek.stages.service.InternshipService;
import tn.tekup.unitek.stages.service.InternshipService.CompanyData;
import tn.tekup.unitek.stages.web.StagesViews.CompanyDto;
import tn.tekup.unitek.stages.web.StagesViews.DefenseDto;
import tn.tekup.unitek.stages.web.StagesViews.InternshipDto;
import tn.tekup.unitek.stages.web.StagesViews.JuryDto;
import tn.tekup.unitek.stages.web.StagesViews.MentionDto;
import tn.tekup.unitek.stages.web.StagesViews.NatureDto;
import tn.tekup.unitek.stages.web.StagesViews.SessionDto;

/** Back-office screens of the Stages module (internship office). */
@Tag(name = "Internships (stages)", description = "Companies, internships, juries, defense sessions, defenses")
@RestController
@RequestMapping("/api/stages")
class StagesController {

    record CompanyRequest(@NotBlank String name, String sector, String email, String phone, Address address,
            boolean partner) {
    }

    /** The academic supervisor; left out, the one the student chose (or the teacher the request was handed to). */
    record ApproveRequest(UUID academicSupervisorId) {
    }

    record CampaignRequest(@NotBlank String name, @NotNull UUID academicYearId, @Min(1) int yearNumber,
            @NotNull UUID natureId, @NotNull LocalDate opensOn, @NotNull LocalDate closesOn) {
    }

    record AssignRequest(@NotEmpty List<UUID> internshipIds, @NotEmpty List<UUID> teacherIds) {
    }

    record StatusRequest(@NotNull InternshipStatus status, String comment) {
    }

    record InternshipRequest(UUID natureId, UUID companyId, CompanyData newCompany, SupervisorData supervisor,
            @NotBlank String title, String objectives, @NotNull LocalDate startDate, @NotNull LocalDate endDate,
            UUID academicSupervisorId) {
        InternshipData data() {
            return new InternshipData(natureId, companyId, newCompany, supervisor, title, objectives, startDate,
                    endDate, academicSupervisorId);
        }
    }

    record RefuseRequest(@NotBlank String reason) {
    }

    record SessionRequest(@NotBlank String name, @NotNull UUID academicYearId, @NotNull LocalDate startDate,
            @NotNull LocalDate endDate, LocalDate requestsOpenFrom, LocalDate requestsOpenTo) {
    }

    record MemberRequest(UUID teacherId, String externalName, @NotNull JuryRole role) {
    }

    record JuryRequest(@NotNull UUID defenseSessionId, @NotBlank String code, @NotNull LocalDate juryDate,
            UUID roomId, @NotEmpty List<@Valid MemberRequest> members) {
    }

    record DefenseRequest(@NotNull UUID internshipId, @NotNull UUID juryId, @NotNull LocalTime startTime,
            @NotNull LocalTime endTime) {
    }

    /** The mention is one of the establishment's mentions; left out, the grade's mention is used. */
    record GradeRequest(@NotNull BigDecimal grade, UUID mentionId) {
    }

    record MentionRequest(@NotBlank @Size(max = 80) String label, @DecimalMin("0") @DecimalMax("20") BigDecimal minGrade) {
    }

    record NatureRequest(@NotBlank @Size(max = 40) String code, @NotBlank String label, boolean requiresDefense,
            @Min(1) Integer minWeeks, Boolean requiresReport, Boolean requiresCertificate) {

        boolean report() {
            return requiresReport != null ? requiresReport : requiresDefense;
        }

        boolean certificate() {
            return requiresCertificate == null || requiresCertificate;
        }
    }

    private final InternshipService internships;
    private final DefenseService defenses;
    private final StagesViews views;

    private final InternshipNatureRepository natureRepository;
    private final CompanyRepository companyRepository;
    private final InternshipRepository internshipRepository;
    private final DefenseSessionRepository sessionRepository;
    private final JuryRepository juryRepository;
    private final FileStorage fileStorage;

    // What each list can be filtered and sorted on (query key -> entity field); q searches the listed fields.
    private static final ListQuery.Shape NATURES = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "code", "code", "label", "label.fr", "studyLevelId", "studyLevelId",
                    "minWeeks", "minWeeks"),
            List.of("code", "label.fr"), Sort.by("code"));
    private static final ListQuery.Shape COMPANIES = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "name", "name", "sector", "sector", "taxNumber", "taxNumber",
                    "email", "email", "phone", "phone", "active", "active", "city", "address.city"),
            List.of("name", "sector", "taxNumber", "email", "service"), Sort.by("name"));
    private static final ListQuery.Shape INTERNSHIPS = new ListQuery.Shape(
            Map.ofEntries(Map.entry("recordNumber", "recordNumber"), Map.entry("status", "status"),
                    Map.entry("campaignId", "campaign.id"), Map.entry("followUpTeacherId", "followUpTeacherId"),
                    Map.entry("companyId", "company.id"),
                    Map.entry("natureId", "nature.id"), Map.entry("studentId", "studentId"),
                    Map.entry("academicYearId", "academicYearId"),
                    Map.entry("academicSupervisorId", "academicSupervisorId"),
                    Map.entry("referenceNumber", "referenceNumber"), Map.entry("title", "title"),
                    Map.entry("startDate", "startDate"), Map.entry("endDate", "endDate")),
            List.of("referenceNumber", "title"), Sort.by(Sort.Direction.DESC, "createdAt"));
    private static final ListQuery.Shape DEFENSE_SESSIONS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "name", "name", "academicYearId", "academicYearId",
                    "startDate", "startDate", "endDate", "endDate"),
            List.of("name"), Sort.by(Sort.Direction.DESC, "startDate"));
    private static final ListQuery.Shape JURIES = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "code", "code", "juryDate", "juryDate", "roomId", "roomId",
                    "defenseSessionId", "defenseSession.id"),
            List.of("code"), Sort.by("juryDate", "code"));

    StagesController(InternshipService internships, DefenseService defenses, StagesViews views,
            InternshipNatureRepository natureRepository, CompanyRepository companyRepository,
            InternshipRepository internshipRepository, DefenseSessionRepository sessionRepository,
            JuryRepository juryRepository, FileStorage fileStorage) {
        this.fileStorage = fileStorage;
        this.natureRepository = natureRepository;
        this.companyRepository = companyRepository;
        this.internshipRepository = internshipRepository;
        this.sessionRepository = sessionRepository;
        this.juryRepository = juryRepository;
        this.internships = internships;
        this.defenses = defenses;
        this.views = views;
    }

    @PostMapping("/natures")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('InternshipNature', 'CREATE')")
    NatureDto createNature(@Valid @RequestBody NatureRequest r) {
        return NatureDto.from(internships.saveNature(null, r.code().trim(), r.label().trim(), r.requiresDefense(),
                r.minWeeks(), r.report(), r.certificate()));
    }

    @PutMapping("/natures/{id}")
    @PreAuthorize("@perm.can('InternshipNature', 'WRITE')")
    NatureDto updateNature(@PathVariable UUID id, @Valid @RequestBody NatureRequest r) {
        return NatureDto.from(internships.saveNature(id, r.code().trim(), r.label().trim(), r.requiresDefense(),
                r.minWeeks(), r.report(), r.certificate()));
    }

    @GetMapping("/natures")
    @PreAuthorize("@perm.can('InternshipNature', 'READ') or @perm.can('Internship', 'READ')"
            + " or @perm.can('InternshipCampaign', 'READ')")
    Object natures(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(natureRepository, NATURES, NatureDto::from);
    }

    @GetMapping("/companies")
    @PreAuthorize("@perm.can('Company', 'READ')")
    @Transactional(readOnly = true)
    Object companies(@RequestParam Map<String, String> params) {
        // The back office lists the deactivated companies too; the choices offered elsewhere do not.
        ListQuery query = params.containsKey("all") ? ListQuery.of(params) : ListQuery.of(params).with("active", "true");
        return query.answer(companyRepository, COMPANIES, CompanyDto::from);
    }

    @PostMapping("/companies")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Company', 'CREATE')")
    CompanyDto createCompany(@Valid @RequestBody CompanyRequest r) {
        return CompanyDto.from(internships.createCompany(
                new CompanyData(r.name(), r.sector(), r.email(), r.phone(), r.address()), r.partner()));
    }

    @PutMapping("/companies/{id}")
    @PreAuthorize("@perm.can('Company', 'WRITE')")
    @Transactional
    CompanyDto updateCompany(@PathVariable UUID id, @Valid @RequestBody CompanyRequest r) {
        return CompanyDto.from(internships.updateCompany(id,
                new CompanyData(r.name(), r.sector(), r.email(), r.phone(), r.address()), r.partner()));
    }

    @GetMapping("/internships")
    @PreAuthorize("@perm.can('Internship', 'READ')")
    @Transactional(readOnly = true)
    Object internships(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(internshipRepository, INTERNSHIPS, i -> views.internship(i, false));
    }

    @GetMapping("/internships/{id}")
    @PreAuthorize("@perm.can('Internship', 'READ')")
    @Transactional(readOnly = true)
    InternshipDto internship(@PathVariable UUID id) {
        return views.internship(internships.internship(id), false);
    }

    /** Validates an approved internship without defense; its required documents must be uploaded. */
    @PostMapping("/internships/{id}/validate")
    @PreAuthorize("@perm.can('Internship', 'WRITE')")
    @Transactional
    InternshipDto validate(@PathVariable UUID id) {
        return views.internship(internships.validate(id), false);
    }

    /** The office uploads (or replaces) the report, the certificate or another document for the student. */
    @PostMapping(value = "/internships/{id}/documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Internship', 'WRITE')")
    @Transactional
    InternshipDto addDocument(@PathVariable UUID id, @RequestParam InternshipDocumentType documentType,
            @RequestParam MultipartFile file) {
        Internship internship = internships.internship(id);
        UUID fileId = fileStorage.store(file, FileStorage.MAX_MESSAGE_ATTACHMENT_BYTES, FileStorage.DOCUMENT_TYPES);
        return views.internship(internships.addDocument(internship, documentType, fileId), false);
    }

    @DeleteMapping("/internships/{id}/documents/{documentId}")
    @PreAuthorize("@perm.can('Internship', 'WRITE')")
    @Transactional
    InternshipDto removeDocument(@PathVariable UUID id, @PathVariable UUID documentId) {
        return views.internship(internships.removeDocument(id, documentId), false);
    }

    /** A short-lived link to open a document. */
    @GetMapping("/internships/{id}/documents/{documentId}/link")
    @PreAuthorize("@perm.can('Internship', 'READ')")
    Map<String, String> documentLink(@PathVariable UUID id, @PathVariable UUID documentId) {
        return Map.of("url", fileStorage.downloadUrl(internships.documentFile(id, documentId), Duration.ofMinutes(10)));
    }

    @PostMapping("/internships/{id}/approve")
    @PreAuthorize("@perm.can('Internship', 'WRITE')")
    @Transactional
    InternshipDto approve(@PathVariable UUID id, @Valid @RequestBody ApproveRequest r) {
        return views.internship(internships.approve(id, r.academicSupervisorId()), false);
    }

    @PostMapping("/internships/{id}/refuse")
    @PreAuthorize("@perm.can('Internship', 'WRITE')")
    @Transactional
    InternshipDto refuse(@PathVariable UUID id, @Valid @RequestBody RefuseRequest r) {
        return views.internship(internships.refuse(id, r.reason()), false);
    }

    @PostMapping("/internships/{id}/authorize-defense")
    @PreAuthorize("@perm.can('Internship', 'WRITE')")
    @Transactional
    InternshipDto authorizeDefense(@PathVariable UUID id) {
        return views.internship(internships.authorizeDefense(id), false);
    }

    // ---- Request sessions (campagnes de demandes de stage)

    @GetMapping("/campaigns")
    @PreAuthorize("@perm.can('InternshipCampaign', 'READ') or @perm.can('Internship', 'READ')")
    @Transactional(readOnly = true)
    List<CampaignDto> campaigns() {
        return internships.campaigns().stream()
                .map(c -> views.campaign(c, internshipRepository.countByCampaign_Id(c.getId()))).toList();
    }

    @PostMapping("/campaigns")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('InternshipCampaign', 'CREATE')")
    @Transactional
    CampaignDto createCampaign(@Valid @RequestBody CampaignRequest r) {
        return views.campaign(internships.saveCampaign(null, campaignData(r)), 0);
    }

    @PutMapping("/campaigns/{id}")
    @PreAuthorize("@perm.can('InternshipCampaign', 'WRITE')")
    @Transactional
    CampaignDto updateCampaign(@PathVariable UUID id, @Valid @RequestBody CampaignRequest r) {
        return views.campaign(internships.saveCampaign(id, campaignData(r)), internshipRepository.countByCampaign_Id(id));
    }

    private static CampaignData campaignData(CampaignRequest r) {
        return new CampaignData(r.name(), r.academicYearId(), r.yearNumber(), r.natureId(), r.opensOn(), r.closesOn());
    }

    // ---- Changes, hand-out to teachers, status

    @PutMapping("/internships/{id}")
    @PreAuthorize("@perm.can('Internship', 'WRITE')")
    @Transactional
    InternshipDto updateInternship(@PathVariable UUID id, @Valid @RequestBody InternshipRequest r) {
        return views.internship(internships.updateByOffice(id, r.data()), false);
    }

    /** Hands the requests to one teacher, or shares them out between several (in turn). */
    @PostMapping("/internships/assign")
    @PreAuthorize("@perm.can('Internship', 'WRITE')")
    @Transactional
    List<InternshipDto> assign(@Valid @RequestBody AssignRequest r) {
        return internships.assign(r.internshipIds(), r.teacherIds()).stream()
                .map(i -> views.internship(i, false)).toList();
    }

    @PostMapping("/internships/{id}/unassign")
    @PreAuthorize("@perm.can('Internship', 'WRITE')")
    @Transactional
    InternshipDto unassign(@PathVariable UUID id) {
        return views.internship(internships.unassign(id), false);
    }

    /** Sets any status (a correction by the office), kept in the history. */
    @PostMapping("/internships/{id}/status")
    @PreAuthorize("@perm.can('Internship', 'WRITE')")
    @Transactional
    InternshipDto changeStatus(@PathVariable UUID id, @Valid @RequestBody StatusRequest r) {
        return views.internship(internships.forceStatus(id, r.status(), r.comment()), false);
    }

    @GetMapping("/defense-sessions")
    @PreAuthorize("@perm.can('DefenseSession', 'READ')")
    Object sessions(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(sessionRepository, DEFENSE_SESSIONS, SessionDto::from);
    }

    @PostMapping("/defense-sessions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('DefenseSession', 'CREATE')")
    SessionDto createSession(@Valid @RequestBody SessionRequest r) {
        return SessionDto.from(defenses.createSession(new SessionData(r.name(), r.academicYearId(), r.startDate(),
                r.endDate(), r.requestsOpenFrom(), r.requestsOpenTo())));
    }

    @PutMapping("/defense-sessions/{id}")
    @PreAuthorize("@perm.can('DefenseSession', 'WRITE')")
    @Transactional
    SessionDto updateSession(@PathVariable UUID id, @Valid @RequestBody SessionRequest r) {
        return SessionDto.from(defenses.updateSession(id, new SessionData(r.name(), r.academicYearId(), r.startDate(),
                r.endDate(), r.requestsOpenFrom(), r.requestsOpenTo())));
    }

    @GetMapping("/juries")
    @PreAuthorize("@perm.can('Jury', 'READ')")
    @Transactional(readOnly = true)
    Object juries(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(juryRepository, JURIES, views::jury);
    }

    @PostMapping("/juries")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Jury', 'CREATE')")
    @Transactional
    JuryDto createJury(@Valid @RequestBody JuryRequest r) {
        List<MemberData> members = r.members().stream()
                .map(m -> new MemberData(m.teacherId(), m.externalName(), m.role()))
                .toList();
        return views.jury(defenses.createJury(r.defenseSessionId(), r.code(), r.juryDate(), r.roomId(), members));
    }

    @PutMapping("/juries/{id}")
    @PreAuthorize("@perm.can('Jury', 'WRITE')")
    @Transactional
    JuryDto updateJury(@PathVariable UUID id, @Valid @RequestBody JuryRequest r) {
        List<MemberData> members = r.members().stream()
                .map(m -> new MemberData(m.teacherId(), m.externalName(), m.role()))
                .toList();
        return views.jury(defenses.updateJury(id, r.defenseSessionId(), r.code(), r.juryDate(), r.roomId(), members));
    }

    @PutMapping("/defenses/{id}")
    @PreAuthorize("@perm.can('Defense', 'WRITE')")
    @Transactional
    DefenseDto reschedule(@PathVariable UUID id, @Valid @RequestBody DefenseRequest r) {
        return views.defense(defenses.reschedule(id, r.juryId(), r.startTime(), r.endTime()), false);
    }

    @PostMapping("/defenses")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Defense', 'CREATE')")
    @Transactional
    DefenseDto schedule(@Valid @RequestBody DefenseRequest r) {
        return views.defense(defenses.schedule(r.internshipId(), r.juryId(), r.startTime(), r.endTime()), false);
    }

    @PatchMapping("/defenses/{id}/grade")
    @PreAuthorize("@perm.can('Defense', 'WRITE')")
    @Transactional
    DefenseDto grade(@PathVariable UUID id, @Valid @RequestBody GradeRequest r) {
        return views.defense(defenses.recordGrade(id, r.grade(), r.mentionId()), false);
    }

    @GetMapping("/mentions")
    @PreAuthorize("@perm.can('DefenseMention', 'READ') or @perm.can('Defense', 'READ')")
    @Transactional(readOnly = true)
    List<MentionDto> mentions() {
        return defenses.mentions().stream().map(MentionDto::from).toList();
    }

    @PostMapping("/mentions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('DefenseMention', 'CREATE')")
    @Transactional
    MentionDto createMention(@Valid @RequestBody MentionRequest r) {
        return MentionDto.from(defenses.saveMention(null, r.label().trim(), r.minGrade()));
    }

    @PutMapping("/mentions/{id}")
    @PreAuthorize("@perm.can('DefenseMention', 'WRITE')")
    @Transactional
    MentionDto updateMention(@PathVariable UUID id, @Valid @RequestBody MentionRequest r) {
        return MentionDto.from(defenses.saveMention(id, r.label().trim(), r.minGrade()));
    }

    @PostMapping("/defenses/{id}/publish")
    @PreAuthorize("@perm.can('Defense', 'WRITE')")
    @Transactional
    DefenseDto publish(@PathVariable UUID id) {
        return views.defense(defenses.publish(id), false);
    }
}
