package tn.tekup.unitek.reunions.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import tn.tekup.unitek.reunions.domain.ActionStatus;
import tn.tekup.unitek.reunions.domain.DecisionStatus;
import tn.tekup.unitek.reunions.domain.LocationKind;
import tn.tekup.unitek.reunions.domain.Meeting;
import tn.tekup.unitek.reunions.domain.MeetingCategory;
import tn.tekup.unitek.reunions.domain.MeetingStatus;
import tn.tekup.unitek.reunions.domain.MeetingTypeRepository;
import tn.tekup.unitek.reunions.domain.MinutesStatus;
import tn.tekup.unitek.reunions.domain.ParticipantResponse;
import tn.tekup.unitek.reunions.domain.RaaTagRepository;
import tn.tekup.unitek.reunions.domain.Recurrence;
import tn.tekup.unitek.reunions.domain.ReviewVerdict;
import tn.tekup.unitek.reunions.domain.StructuralProjectRepository;
import tn.tekup.unitek.reunions.service.ActionService;
import tn.tekup.unitek.reunions.service.ActionService.ActionData;
import tn.tekup.unitek.reunions.service.ActionService.DecisionData;
import tn.tekup.unitek.reunions.service.MeetingCalendarService;
import tn.tekup.unitek.reunions.service.MeetingCatalogService;
import tn.tekup.unitek.reunions.service.Ics;
import tn.tekup.unitek.reunions.service.MeetingAccess;
import tn.tekup.unitek.reunions.service.MeetingQueries;
import tn.tekup.unitek.reunions.service.MeetingQueries.Filter;
import tn.tekup.unitek.reunions.service.MeetingService;
import tn.tekup.unitek.reunions.service.MeetingService.AgendaData;
import tn.tekup.unitek.reunions.service.MeetingService.AttendanceLine;
import tn.tekup.unitek.reunions.service.MeetingService.Guest;
import tn.tekup.unitek.reunions.service.MeetingService.Invitees;
import tn.tekup.unitek.reunions.service.MeetingService.MeetingData;
import tn.tekup.unitek.reunions.service.MeetingService.Repeat;
import tn.tekup.unitek.reunions.service.MinutesService;
import tn.tekup.unitek.reunions.service.MinutesService.EntryData;
import tn.tekup.unitek.reunions.service.RetentionService;
import tn.tekup.unitek.reunions.web.ReunionsViews.ActionDto;
import tn.tekup.unitek.reunions.web.ReunionsViews.DecisionDto;
import tn.tekup.unitek.reunions.web.ReunionsViews.EventDto;
import tn.tekup.unitek.reunions.web.ReunionsViews.MeetingDetail;
import tn.tekup.unitek.reunions.web.ReunionsViews.MeetingRow;
import tn.tekup.unitek.reunions.web.ReunionsViews.Names;
import tn.tekup.unitek.reunions.web.ReunionsViews.ProjectDto;
import tn.tekup.unitek.reunions.web.ReunionsViews.TagDto;
import tn.tekup.unitek.reunions.web.ReunionsViews.TypeDto;
import tn.tekup.unitek.shared.security.CurrentUser;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.tenant.TenantContext;

/**
 * The Réunions module, for the back office and the teacher portal alike: anyone signed in sees the meetings they
 * organise, write or are invited to; the rights of their role (Meeting, MeetingMinutes, Decision, MeetingAction,
 * MeetingType, StructuralProject, RaaTag) open the rest.
 */
@Tag(name = "Réunions", description = "Meetings, participants, ordre du jour, documents, minutes, decisions, actions")
@RestController
@RequestMapping("/api/reunions")
class ReunionsController {

    record MeetingRequest(@NotBlank String title, String purpose, @NotNull UUID typeId, UUID projectId,
            UUID departmentId, @NotNull LocalDate meetingDate, @NotNull LocalTime startsAt, @NotNull LocalTime endsAt,
            LocationKind locationKind, UUID roomId, String locationDetail, String videoLink, UUID writerUserId,
            boolean confidential) {
        MeetingData data() {
            return new MeetingData(title, purpose, typeId, projectId, departmentId, meetingDate, startsAt, endsAt,
                    locationKind, roomId, locationDetail, videoLink, writerUserId, confidential);
        }
    }

    /** A new meeting: its details, how it repeats, who is invited (picker choices, guests) and its ordre du jour. */
    record CreateRequest(@Valid @NotNull MeetingRequest meeting, Recurrence recurrence, LocalDate repeatUntil,
            List<LocalDate> repeatDates, List<String> requiredKeys, List<String> optionalKeys, List<Guest> guests,
            List<AgendaData> agenda) {
    }

    record UpdateRequest(@Valid @NotNull MeetingRequest meeting, boolean applyToSeries) {
    }

    record PostponeRequest(@NotNull LocalDate meetingDate, @NotNull LocalTime startsAt, @NotNull LocalTime endsAt,
            String reason) {
    }

    record CancelRequest(String reason, boolean wholeSeries) {
    }

    record InviteRequest(List<String> keys, boolean required, Guest guest) {
    }

    record RequiredRequest(boolean required) {
    }

    record RespondRequest(@NotNull ParticipantResponse response, String note) {
    }

    record AttendanceRequest(List<AttendanceLine> lines) {
    }

    record RemindRequest(boolean onlyPending) {
    }

    record OrderRequest(List<UUID> itemIds) {
    }

    record MinutesRequest(String summary, List<EntryData> entries) {
    }

    record ReviewRequest(@NotNull ReviewVerdict verdict, String comment) {
    }

    record StatusRequest(@NotNull ActionStatus status, String comment) {
    }

    record CarryOverRequest(@NotNull UUID meetingId) {
    }

    record LinkDto(String url) {
    }

    record FeedDto(String path) {
    }

    record CountDto(int count) {
    }

    record DashboardDto(List<MeetingRow> upcoming, List<MeetingRow> past, int organised, int invited,
            List<MeetingRow> toAnswer, List<MeetingRow> minutesToWrite, List<MeetingRow> minutesToReview,
            List<ActionDto> myActions, int overdueActions) {
    }

    record LateMinutesDto(MeetingRow meeting, MinutesStatus minutesStatus, long days) {
    }

    record GovernanceDto(List<LateMinutesDto> lateMinutes, List<DecisionDto> pendingDecisions,
            List<ActionDto> openActions, List<MeetingQueries.Group> byType, List<MeetingQueries.Group> byDepartment,
            List<MeetingQueries.Group> byOrganizer, List<MeetingQueries.Group> byProject) {
    }

    record RetentionDto(int count, List<MeetingRow> meetings) {
    }

    record DepartmentDto(UUID id, String code, String name) {
    }

    record YearDto(UUID id, String code, LocalDate startDate, LocalDate endDate) {
    }

    private final MeetingService meetings;
    private final MinutesService minutes;
    private final ActionService actions;
    private final MeetingQueries queries;
    private final MeetingCatalogService catalog;
    private final MeetingCalendarService calendar;
    private final RetentionService retention;
    private final MeetingAccess access;
    private final ReunionsViews views;
    private final ReunionsExports exports;
    private final MeetingTypeRepository types;
    private final StructuralProjectRepository projects;
    private final RaaTagRepository tags;
    private final CurrentUserProvider currentUser;

    ReunionsController(MeetingService meetings, MinutesService minutes, ActionService actions, MeetingQueries queries,
            MeetingCatalogService catalog, MeetingCalendarService calendar, RetentionService retention, MeetingAccess access,
            ReunionsViews views, ReunionsExports exports, MeetingTypeRepository types,
            StructuralProjectRepository projects, RaaTagRepository tags, CurrentUserProvider currentUser) {
        this.meetings = meetings;
        this.minutes = minutes;
        this.actions = actions;
        this.queries = queries;
        this.catalog = catalog;
        this.calendar = calendar;
        this.retention = retention;
        this.access = access;
        this.views = views;
        this.exports = exports;
        this.types = types;
        this.projects = projects;
        this.tags = tags;
        this.currentUser = currentUser;
    }

    // ---- Lists of the module (types, projects, tags, departments) --------------------------------------------------

    /** Every signed-in user reads them (to plan or read a meeting); changing them needs the rights. */
    @GetMapping("/types")
    @Transactional(readOnly = true)
    List<TypeDto> types() {
        return types.findAllByOrderByCode().stream().map(TypeDto::from).toList();
    }

    @PostMapping("/types")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('MeetingType', 'CREATE')")
    TypeDto createType(@RequestBody MeetingCatalogService.TypeData r) {
        return TypeDto.from(catalog.saveType(null, r));
    }

    @PutMapping("/types/{id}")
    @PreAuthorize("@perm.can('MeetingType', 'WRITE')")
    TypeDto updateType(@PathVariable UUID id, @RequestBody MeetingCatalogService.TypeData r) {
        return TypeDto.from(catalog.saveType(id, r));
    }

    @GetMapping("/projects")
    @Transactional(readOnly = true)
    List<ProjectDto> projects() {
        Names names = views.names();
        return projects.findAllByOrderByCode().stream().map(p -> views.project(p, names)).toList();
    }

    @PostMapping("/projects")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('StructuralProject', 'CREATE')")
    ProjectDto createProject(@RequestBody MeetingCatalogService.ProjectData r) {
        return views.project(catalog.saveProject(null, r), views.names());
    }

    @PutMapping("/projects/{id}")
    @PreAuthorize("@perm.can('StructuralProject', 'WRITE')")
    ProjectDto updateProject(@PathVariable UUID id, @RequestBody MeetingCatalogService.ProjectData r) {
        return views.project(catalog.saveProject(id, r), views.names());
    }

    @GetMapping("/tags")
    @Transactional(readOnly = true)
    List<TagDto> tags() {
        return tags.findAllByOrderByLabel().stream().map(TagDto::from).toList();
    }

    @PostMapping("/tags")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('RaaTag', 'CREATE')")
    TagDto createTag(@RequestBody MeetingCatalogService.TagData r) {
        return TagDto.from(catalog.saveTag(null, r));
    }

    @PutMapping("/tags/{id}")
    @PreAuthorize("@perm.can('RaaTag', 'WRITE')")
    TagDto updateTag(@PathVariable UUID id, @RequestBody MeetingCatalogService.TagData r) {
        return TagDto.from(catalog.saveTag(id, r));
    }

    @GetMapping("/departments")
    @Transactional(readOnly = true)
    List<DepartmentDto> departments() {
        return views.departments().stream().map(d -> new DepartmentDto(d.id(), d.code(), d.name())).toList();
    }

    /** The academic years, newest first: the archive is browsed by year. */
    @GetMapping("/academic-years")
    @Transactional(readOnly = true)
    List<YearDto> academicYears() {
        return views.academicYears().stream()
                .map(y -> new YearDto(y.id(), y.code(), y.startDate(), y.endDate()))
                .sorted(java.util.Comparator.comparing(YearDto::startDate).reversed()).toList();
    }

    // ---- Meetings -------------------------------------------------------------------------------------------------

    /** The meetings matching the filters (scope "mine" or "all"); also the archive by academic year and the search. */
    @GetMapping("/meetings")
    @Transactional(readOnly = true)
    List<MeetingRow> list(@RequestParam Map<String, String> params) {
        CurrentUser me = currentUser.require();
        return views.rows(me, queries.search(me, filter(params)), views.names());
    }

    @GetMapping("/meetings/{id}")
    @Transactional(readOnly = true)
    MeetingDetail detail(@PathVariable UUID id) {
        CurrentUser me = currentUser.require();
        Meeting m = meetings.meeting(id);
        access.requireSee(me, m);
        return views.detail(me, m);
    }

    /** Creates the meeting (all its dates when it repeats); returns the first one. */
    @PostMapping("/meetings")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Meeting', 'CREATE')")
    @Transactional
    List<MeetingRow> create(@Valid @RequestBody CreateRequest r) {
        CurrentUser me = currentUser.require();
        List<Invitees> invitees = List.of(new Invitees(orEmpty(r.requiredKeys()), true),
                new Invitees(orEmpty(r.optionalKeys()), false));
        List<Meeting> created = meetings.create(me, r.meeting().data(),
                new Repeat(r.recurrence() == null ? Recurrence.NONE : r.recurrence(), r.repeatUntil(),
                        orEmpty(r.repeatDates())), invitees, orEmpty(r.guests()), orEmpty(r.agenda()));
        return views.rows(me, created, views.names()).stream()
                .sorted(Comparator.comparing(MeetingRow::meetingDate)).toList();
    }

    @PutMapping("/meetings/{id}")
    @Transactional
    MeetingDetail update(@PathVariable UUID id, @Valid @RequestBody UpdateRequest r) {
        CurrentUser me = currentUser.require();
        return views.detail(me, meetings.update(me, id, r.meeting().data(), r.applyToSeries()));
    }

    @PostMapping("/meetings/{id}/postpone")
    @Transactional
    MeetingDetail postpone(@PathVariable UUID id, @Valid @RequestBody PostponeRequest r) {
        CurrentUser me = currentUser.require();
        return views.detail(me, meetings.postpone(me, id, r.meetingDate(), r.startsAt(), r.endsAt(), r.reason()));
    }

    @PostMapping("/meetings/{id}/cancel")
    @Transactional
    MeetingDetail cancel(@PathVariable UUID id, @RequestBody CancelRequest r) {
        CurrentUser me = currentUser.require();
        return views.detail(me, meetings.cancel(me, id, r.reason(), r.wholeSeries()));
    }

    // ---- Participants ---------------------------------------------------------------------------------------------

    @PostMapping("/meetings/{id}/participants")
    @Transactional
    MeetingDetail invite(@PathVariable UUID id, @RequestBody InviteRequest r) {
        CurrentUser me = currentUser.require();
        meetings.invite(me, id, new Invitees(orEmpty(r.keys()), r.required()), r.guest());
        return views.detail(me, meetings.meeting(id));
    }

    @PutMapping("/meetings/{id}/participants/{participantId}")
    @Transactional
    MeetingDetail setRequired(@PathVariable UUID id, @PathVariable UUID participantId,
            @RequestBody RequiredRequest r) {
        CurrentUser me = currentUser.require();
        meetings.setRequired(me, id, participantId, r.required());
        return views.detail(me, meetings.meeting(id));
    }

    @DeleteMapping("/meetings/{id}/participants/{participantId}")
    @Transactional
    MeetingDetail uninvite(@PathVariable UUID id, @PathVariable UUID participantId) {
        CurrentUser me = currentUser.require();
        meetings.removeParticipant(me, id, participantId);
        return views.detail(me, meetings.meeting(id));
    }

    /** The signed-in participant answers: ACCEPTED, DECLINED or UNAVAILABLE. */
    @PostMapping("/meetings/{id}/respond")
    @Transactional
    MeetingDetail respond(@PathVariable UUID id, @Valid @RequestBody RespondRequest r) {
        CurrentUser me = currentUser.require();
        meetings.respond(me, id, r.response(), r.note());
        return views.detail(me, meetings.meeting(id));
    }

    @PutMapping("/meetings/{id}/attendance")
    @Transactional
    MeetingDetail attendance(@PathVariable UUID id, @RequestBody AttendanceRequest r) {
        CurrentUser me = currentUser.require();
        meetings.attendance(me, id, orEmpty(r.lines()));
        return views.detail(me, meetings.meeting(id));
    }

    @PostMapping("/meetings/{id}/remind")
    @Transactional
    CountDto remind(@PathVariable UUID id, @RequestBody RemindRequest r) {
        return new CountDto(meetings.remind(currentUser.require(), id, r.onlyPending()));
    }

    // ---- Ordre du jour --------------------------------------------------------------------------------------------

    @PostMapping("/meetings/{id}/agenda")
    @Transactional
    MeetingDetail addItem(@PathVariable UUID id, @RequestBody AgendaData r) {
        CurrentUser me = currentUser.require();
        meetings.addItem(me, id, r);
        return views.detail(me, meetings.meeting(id));
    }

    @PutMapping("/meetings/{id}/agenda/{itemId}")
    @Transactional
    MeetingDetail updateItem(@PathVariable UUID id, @PathVariable UUID itemId, @RequestBody AgendaData r) {
        CurrentUser me = currentUser.require();
        meetings.updateItem(me, id, itemId, r);
        return views.detail(me, meetings.meeting(id));
    }

    @DeleteMapping("/meetings/{id}/agenda/{itemId}")
    @Transactional
    MeetingDetail deleteItem(@PathVariable UUID id, @PathVariable UUID itemId) {
        CurrentUser me = currentUser.require();
        meetings.deleteItem(me, id, itemId);
        return views.detail(me, meetings.meeting(id));
    }

    @PutMapping("/meetings/{id}/agenda-order")
    @Transactional
    MeetingDetail reorder(@PathVariable UUID id, @RequestBody OrderRequest r) {
        CurrentUser me = currentUser.require();
        meetings.reorder(me, id, orEmpty(r.itemIds()));
        return views.detail(me, meetings.meeting(id));
    }

    // ---- Documents ------------------------------------------------------------------------------------------------

    /** A document (PDF, Word, Excel, PowerPoint...), or a new version of one when documentKey is given. */
    @PostMapping(value = "/meetings/{id}/documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    MeetingDetail upload(@PathVariable UUID id, @RequestPart("file") MultipartFile file,
            @RequestParam(required = false) String title, @RequestParam(required = false) UUID agendaItemId,
            @RequestParam(defaultValue = "false") boolean confidential,
            @RequestParam(required = false) UUID documentKey) {
        CurrentUser me = currentUser.require();
        meetings.upload(me, id, file, title, agendaItemId, confidential, documentKey);
        return views.detail(me, meetings.meeting(id));
    }

    @DeleteMapping("/meetings/{id}/documents/{documentKey}")
    @Transactional
    MeetingDetail deleteDocument(@PathVariable UUID id, @PathVariable UUID documentKey) {
        CurrentUser me = currentUser.require();
        meetings.deleteDocument(me, id, documentKey);
        return views.detail(me, meetings.meeting(id));
    }

    @GetMapping("/meetings/{id}/documents/{documentId}/link")
    LinkDto documentLink(@PathVariable UUID id, @PathVariable UUID documentId) {
        return new LinkDto(meetings.documentLink(currentUser.require(), id, documentId));
    }

    // ---- Compte rendu ---------------------------------------------------------------------------------------------

    @PutMapping("/meetings/{id}/minutes")
    @Transactional
    MeetingDetail saveMinutes(@PathVariable UUID id, @RequestBody MinutesRequest r) {
        CurrentUser me = currentUser.require();
        minutes.save(me, id, r.summary(), orEmpty(r.entries()));
        return views.detail(me, meetings.meeting(id));
    }

    @PostMapping("/meetings/{id}/minutes/submit")
    @Transactional
    MeetingDetail submitMinutes(@PathVariable UUID id) {
        CurrentUser me = currentUser.require();
        minutes.submit(me, id);
        return views.detail(me, meetings.meeting(id));
    }

    @PostMapping("/meetings/{id}/minutes/review")
    @Transactional
    MeetingDetail reviewMinutes(@PathVariable UUID id, @Valid @RequestBody ReviewRequest r) {
        CurrentUser me = currentUser.require();
        minutes.review(me, id, r.verdict(), r.comment());
        return views.detail(me, meetings.meeting(id));
    }

    @PostMapping("/meetings/{id}/minutes/validate")
    @Transactional
    MeetingDetail validateMinutes(@PathVariable UUID id) {
        CurrentUser me = currentUser.require();
        minutes.validate(me, id);
        return views.detail(me, meetings.meeting(id));
    }

    @PostMapping("/meetings/{id}/minutes/publish")
    @Transactional
    MeetingDetail publishMinutes(@PathVariable UUID id) {
        CurrentUser me = currentUser.require();
        minutes.publish(me, id);
        return views.detail(me, meetings.meeting(id));
    }

    @PostMapping("/meetings/{id}/minutes/reopen")
    @Transactional
    MeetingDetail reopenMinutes(@PathVariable UUID id) {
        CurrentUser me = currentUser.require();
        minutes.reopen(me, id);
        return views.detail(me, meetings.meeting(id));
    }

    /** The minutes as a Word document. */
    @GetMapping("/meetings/{id}/minutes.doc")
    @Transactional(readOnly = true)
    ResponseEntity<byte[]> minutesDoc(@PathVariable UUID id) {
        return exports.minutesDoc(detail(id));
    }

    // ---- Decisions and actions ------------------------------------------------------------------------------------

    @PostMapping("/meetings/{id}/decisions")
    @Transactional
    MeetingDetail addDecision(@PathVariable UUID id, @RequestBody DecisionData r) {
        CurrentUser me = currentUser.require();
        actions.addDecision(me, id, r);
        return views.detail(me, meetings.meeting(id));
    }

    @PutMapping("/decisions/{decisionId}")
    @Transactional
    MeetingDetail updateDecision(@PathVariable UUID decisionId, @RequestBody DecisionData r) {
        CurrentUser me = currentUser.require();
        return views.detail(me, actions.updateDecision(me, decisionId, r).getMeeting());
    }

    @DeleteMapping("/decisions/{decisionId}")
    @Transactional
    MeetingDetail deleteDecision(@PathVariable UUID decisionId) {
        CurrentUser me = currentUser.require();
        Meeting m = actions.decision(decisionId).getMeeting();
        actions.deleteDecision(me, decisionId);
        return views.detail(me, m);
    }

    /** The decisions of the meetings the role lets the user see, with filters. */
    @GetMapping("/decisions")
    @Transactional(readOnly = true)
    List<DecisionDto> decisions(@RequestParam(required = false) DecisionStatus status,
            @RequestParam(required = false) UUID projectId, @RequestParam(required = false) UUID tagId,
            @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to) {
        Names names = views.names();
        return queries.decisions(currentUser.require(), status, projectId, tagId, from, to).stream()
                .map(d -> views.decision(d, names)).toList();
    }

    @PostMapping("/meetings/{id}/actions")
    @Transactional
    MeetingDetail addAction(@PathVariable UUID id, @RequestBody ActionData r) {
        CurrentUser me = currentUser.require();
        actions.addAction(me, id, r);
        return views.detail(me, meetings.meeting(id));
    }

    @PutMapping("/actions/{actionId}")
    @Transactional
    ActionDto updateAction(@PathVariable UUID actionId, @RequestBody ActionData r) {
        return views.action(actions.updateAction(currentUser.require(), actionId, r), views.names());
    }

    /** Its owner says where it stands. */
    @PostMapping("/actions/{actionId}/status")
    @Transactional
    ActionDto actionStatus(@PathVariable UUID actionId, @Valid @RequestBody StatusRequest r) {
        return views.action(actions.setStatus(currentUser.require(), actionId, r.status(), r.comment()),
                views.names());
    }

    @PostMapping(value = "/actions/{actionId}/comments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    EventDto comment(@PathVariable UUID actionId, @RequestParam(required = false) String comment,
            @RequestPart(value = "file", required = false) MultipartFile file) {
        return views.event(actions.comment(currentUser.require(), actionId, comment, file), views.names());
    }

    @PostMapping("/actions/{actionId}/carry-over")
    @Transactional
    ActionDto carryOver(@PathVariable UUID actionId, @Valid @RequestBody CarryOverRequest r) {
        return views.action(actions.carryOver(currentUser.require(), actionId, r.meetingId()), views.names());
    }

    @GetMapping("/actions/{actionId}/history")
    @Transactional(readOnly = true)
    List<EventDto> history(@PathVariable UUID actionId) {
        Names names = views.names();
        return actions.history(currentUser.require(), actionId).stream().map(e -> views.event(e, names)).toList();
    }

    @GetMapping("/actions/{actionId}/history/{eventId}/link")
    LinkDto commentFile(@PathVariable UUID actionId, @PathVariable UUID eventId) {
        return new LinkDto(actions.fileLink(currentUser.require(), actionId, eventId));
    }

    /** My actions, or all of them (scope=all, with MeetingAction rights), with filters. */
    @GetMapping("/actions")
    @Transactional(readOnly = true)
    List<ActionDto> actionList(@RequestParam(defaultValue = "mine") String scope,
            @RequestParam(required = false) UUID ownerUserId, @RequestParam(required = false) ActionStatus status,
            @RequestParam(defaultValue = "false") boolean overdue, @RequestParam(required = false) UUID projectId) {
        Names names = views.names();
        return queries.actions(currentUser.require(), "all".equals(scope), ownerUserId, status, overdue, projectId)
                .stream().map(a -> views.action(a, names)).toList();
    }

    // ---- Dashboard and governance ---------------------------------------------------------------------------------

    @GetMapping("/dashboard")
    @Transactional(readOnly = true)
    DashboardDto dashboard() {
        CurrentUser me = currentUser.require();
        MeetingQueries.Dashboard d = queries.dashboard(me);
        Names names = views.names();
        List<ActionDto> mine = d.myActions().stream().map(a -> views.action(a, names)).toList();
        return new DashboardDto(views.rows(me, d.upcoming(), names), views.rows(me, d.past(), names), d.organised(),
                d.invited(), views.rows(me, d.toAnswer(), names), views.rows(me, d.minutesToWrite(), names),
                views.rows(me, d.minutesToReview(), names), mine,
                (int) mine.stream().filter(ActionDto::overdue).count());
    }

    /** The managers' views over every meeting their role shows (Meeting READ). */
    @GetMapping("/governance")
    @PreAuthorize("@perm.can('Meeting', 'READ')")
    @Transactional(readOnly = true)
    GovernanceDto governance(@RequestParam Map<String, String> params) {
        CurrentUser me = currentUser.require();
        Names names = views.names();
        LocalDate since = params.containsKey("pendingSince") && !params.get("pendingSince").isBlank()
                ? LocalDate.parse(params.get("pendingSince")) : null;
        MeetingQueries.Governance g = queries.governance(me, filter(params), since, names::department,
                names::person);
        return new GovernanceDto(g.lateMinutes().stream().map(l -> new LateMinutesDto(views.row(me, l.meeting(),
                names), l.minutesStatus(), l.days())).toList(),
                g.pendingDecisions().stream().map(d -> views.decision(d, names)).toList(),
                g.openActions().stream().map(a -> views.action(a, names)).toList(), g.byType(), g.byDepartment(),
                g.byOrganizer(), g.byProject());
    }

    // ---- Archives and retention -----------------------------------------------------------------------------------

    @GetMapping("/retention")
    @PreAuthorize("@perm.can('Meeting', 'DELETE')")
    @Transactional(readOnly = true)
    RetentionDto expired() {
        CurrentUser me = currentUser.require();
        List<Meeting> expired = retention.expired(LocalDate.now(Ics.ZONE));
        return new RetentionDto(expired.size(), views.rows(me, expired, views.names()));
    }

    @PostMapping("/retention/apply")
    @PreAuthorize("@perm.can('Meeting', 'DELETE')")
    @Transactional
    CountDto applyRetention() {
        return new CountDto(retention.apply(LocalDate.now(Ics.ZONE)));
    }

    // ---- Calendars ------------------------------------------------------------------------------------------------

    /** The user's calendar address, to subscribe to from Google Calendar, Outlook or Teams. */
    @GetMapping("/calendar/feed")
    @Transactional
    FeedDto feed() {
        return feedPath(calendar.token(currentUser.require()));
    }

    @PostMapping("/calendar/feed/reset")
    @Transactional
    FeedDto resetFeed() {
        return feedPath(calendar.resetToken(currentUser.require()));
    }

    private static FeedDto feedPath(String token) {
        return new FeedDto("/api/public/reunions/calendar/" + TenantContext.requireEstablishment() + "/" + token
                + ".ics");
    }

    /** One meeting as an .ics file. */
    @GetMapping("/meetings/{id}/invite.ics")
    ResponseEntity<byte[]> ics(@PathVariable UUID id) {
        return ReunionsExports.file("reunion.ics", MediaType.parseMediaType("text/calendar; charset=UTF-8"),
                calendar.ics(currentUser.require(), id).getBytes(StandardCharsets.UTF_8));
    }

    /** Imports the meetings of an .ics file exported from Google Calendar or Outlook. */
    @PostMapping(value = "/calendar/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    MeetingCalendarService.ImportResult importIcs(@RequestPart("file") MultipartFile file, @RequestParam UUID typeId)
            throws IOException {
        return calendar.importIcs(currentUser.require(), new String(file.getBytes(), StandardCharsets.UTF_8), typeId);
    }

    // ---- Exports --------------------------------------------------------------------------------------------------

    @GetMapping("/exports/meetings.csv")
    @Transactional(readOnly = true)
    ResponseEntity<byte[]> exportMeetings(@RequestParam Map<String, String> params) {
        return exports.meetings(list(params));
    }

    @GetMapping("/exports/decisions.csv")
    @Transactional(readOnly = true)
    ResponseEntity<byte[]> exportDecisions(@RequestParam(required = false) DecisionStatus status,
            @RequestParam(required = false) UUID projectId, @RequestParam(required = false) UUID tagId,
            @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to) {
        return exports.decisions(decisions(status, projectId, tagId, from, to));
    }

    @GetMapping("/exports/actions.csv")
    @Transactional(readOnly = true)
    ResponseEntity<byte[]> exportActions(@RequestParam(defaultValue = "mine") String scope,
            @RequestParam(required = false) UUID ownerUserId, @RequestParam(required = false) ActionStatus status,
            @RequestParam(defaultValue = "false") boolean overdue, @RequestParam(required = false) UUID projectId) {
        return exports.actions(actionList(scope, ownerUserId, status, overdue, projectId));
    }

    /** The RAA: everything tagged in the meetings matching the filters (tagId: one tag only). */
    @GetMapping("/exports/raa.csv")
    @Transactional(readOnly = true)
    ResponseEntity<byte[]> exportRaa(@RequestParam Map<String, String> params) {
        CurrentUser me = currentUser.require();
        Filter f = filter(params);
        return exports.raa(queries.search(me, f), f.tagId(), views.names());
    }

    private static Filter filter(Map<String, String> p) {
        return new Filter(p.getOrDefault("scope", "mine"), date(p, "from"), date(p, "to"), id(p, "typeId"),
                value(p, "category") == null ? null : MeetingCategory.valueOf(value(p, "category")),
                id(p, "departmentId"), id(p, "organizerUserId"), id(p, "projectId"), id(p, "tagId"),
                value(p, "status") == null ? null : MeetingStatus.valueOf(value(p, "status")),
                id(p, "academicYearId"), id(p, "participantUserId"), value(p, "q"),
                value(p, "minutesStatus") == null ? null : MinutesStatus.valueOf(value(p, "minutesStatus")));
    }

    private static String value(Map<String, String> p, String key) {
        String v = p.get(key);
        return v == null || v.isBlank() ? null : v.trim();
    }

    private static UUID id(Map<String, String> p, String key) {
        return value(p, key) == null ? null : UUID.fromString(value(p, key));
    }

    private static LocalDate date(Map<String, String> p, String key) {
        return value(p, key) == null ? null : LocalDate.parse(value(p, key));
    }

    private static <T> List<T> orEmpty(List<T> list) {
        return list == null ? List.of() : list;
    }
}
