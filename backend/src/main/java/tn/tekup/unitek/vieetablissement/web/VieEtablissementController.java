package tn.tekup.unitek.vieetablissement.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Sort;
import tn.tekup.unitek.shared.web.ListQuery;
import tn.tekup.unitek.vieetablissement.domain.AccessEventRepository;
import tn.tekup.unitek.vieetablissement.domain.AccessPointRepository;
import tn.tekup.unitek.vieetablissement.domain.CanteenMenuRepository;
import tn.tekup.unitek.vieetablissement.domain.EntryTicketRepository;
import tn.tekup.unitek.vieetablissement.domain.InfirmaryVisitRepository;
import tn.tekup.unitek.vieetablissement.domain.SurveyRepository;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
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
import tn.tekup.unitek.shared.domain.Audience;
import tn.tekup.unitek.shared.domain.PersonType;
import tn.tekup.unitek.vieetablissement.domain.AccessDirection;
import tn.tekup.unitek.vieetablissement.domain.AccessMethod;
import tn.tekup.unitek.vieetablissement.domain.EntryTicketReason;
import tn.tekup.unitek.vieetablissement.domain.MealType;
import tn.tekup.unitek.vieetablissement.domain.SurveyPurpose;
import tn.tekup.unitek.vieetablissement.service.CampusService;
import tn.tekup.unitek.vieetablissement.service.SurveyService;
import tn.tekup.unitek.vieetablissement.service.SurveyService.QuestionData;
import tn.tekup.unitek.vieetablissement.service.SurveyService.SurveyData;
import tn.tekup.unitek.vieetablissement.web.CampusViews.AccessEventDto;
import tn.tekup.unitek.vieetablissement.web.CampusViews.AccessPointDto;
import tn.tekup.unitek.vieetablissement.web.CampusViews.MenuDto;
import tn.tekup.unitek.vieetablissement.web.CampusViews.SurveyDto;
import tn.tekup.unitek.vieetablissement.web.CampusViews.TicketDto;
import tn.tekup.unitek.vieetablissement.web.CampusViews.VisitDto;

/** Back-office screens of the Vie de l'établissement module. */
@Tag(name = "Campus life (vie etablissement)", description = "Surveys, canteen, infirmary, entry tickets, access control")
@RestController
@RequestMapping("/api/vie-etablissement")
class VieEtablissementController {

    record SurveyRequest(@NotBlank String title, String description, SurveyPurpose purpose, @NotNull Audience audience,
            UUID teachingAssignmentId, Instant opensAt, Instant closesAt, boolean anonymous,
            @NotEmpty List<@Valid QuestionData> questions) {
    }

    record MenuRequest(@NotNull LocalDate menuDate, @NotNull MealType mealType, String items, BigDecimal price) {
    }

    record VisitRequest(@NotNull UUID studentId, Instant visitedAt, @NotBlank String reason, String careGiven,
            boolean guardiansNotified, String followUp) {
    }

    record TicketRequest(@NotNull UUID studentId, @NotNull EntryTicketReason reason, LocalDate validForDate,
            String note, UUID attendanceRecordId) {
    }

    record AccessPointRequest(@NotBlank String code, @NotBlank String name, UUID siteId) {
    }

    record AccessEventRequest(@NotNull UUID accessPointId, @NotNull PersonType personType, @NotNull UUID personId,
            @NotNull AccessDirection direction, @NotNull AccessMethod method, boolean granted) {
    }

    private final SurveyService surveys;
    private final CampusService campus;

    private final SurveyRepository surveyRepository;
    private final CanteenMenuRepository menuRepository;
    private final InfirmaryVisitRepository visitRepository;
    private final EntryTicketRepository ticketRepository;
    private final AccessPointRepository accessPointRepository;
    private final AccessEventRepository accessEventRepository;

    // What each list can be filtered and sorted on (query key -> entity field); q searches the listed fields.
    private static final ListQuery.Shape SURVEYS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "title", "title", "purpose", "purpose", "audience", "audience",
                    "opensAt", "opensAt", "closesAt", "closesAt"),
            List.of("title", "description"), Sort.by(Sort.Direction.DESC, "createdAt"));
    private static final ListQuery.Shape MENUS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "menuDate", "menuDate", "mealType", "mealType",
                    "price", "price.amount"),
            List.of("items"), Sort.by("menuDate", "mealType"));
    private static final ListQuery.Shape VISITS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "studentId", "studentId", "visitedAt", "visitedAt"),
            List.of("reason", "careGiven", "followUp"), Sort.by(Sort.Direction.DESC, "visitedAt"));
    private static final ListQuery.Shape TICKETS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "studentId", "studentId", "reason", "reason",
                    "validForDate", "validForDate"),
            List.of("note"), Sort.by("createdAt"));
    private static final ListQuery.Shape ACCESS_POINTS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "code", "code", "name", "name", "siteId", "siteId"),
            List.of("code", "name"), Sort.by("code"));
    private static final ListQuery.Shape ACCESS_EVENTS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "personType", "personType", "personId", "personId",
                    "occurredAt", "occurredAt", "direction", "direction", "method", "method",
                    "accessPointId", "accessPoint.id"),
            List.of("accessPoint.code", "accessPoint.name"), Sort.by(Sort.Direction.DESC, "occurredAt"));

    VieEtablissementController(SurveyService surveys, CampusService campus, SurveyRepository surveyRepository,
            CanteenMenuRepository menuRepository, InfirmaryVisitRepository visitRepository,
            EntryTicketRepository ticketRepository, AccessPointRepository accessPointRepository,
            AccessEventRepository accessEventRepository) {
        this.surveyRepository = surveyRepository;
        this.menuRepository = menuRepository;
        this.visitRepository = visitRepository;
        this.ticketRepository = ticketRepository;
        this.accessPointRepository = accessPointRepository;
        this.accessEventRepository = accessEventRepository;
        this.surveys = surveys;
        this.campus = campus;
    }

    @GetMapping("/surveys")
    @PreAuthorize("@perm.can('Survey', 'READ')")
    @Transactional(readOnly = true)
    Object surveys(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(surveyRepository, SURVEYS,
                s -> SurveyDto.from(s, surveys.responseCount(s.getId()), null));
    }

    @PostMapping("/surveys")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Survey', 'CREATE')")
    @Transactional
    SurveyDto createSurvey(@Valid @RequestBody SurveyRequest r) {
        return SurveyDto.from(surveys.create(new SurveyData(r.title(), r.description(), r.purpose(), r.audience(),
                r.teachingAssignmentId(), r.opensAt(), r.closesAt(), r.anonymous(), r.questions())), 0L, null);
    }

    @PutMapping("/surveys/{id}")
    @PreAuthorize("@perm.can('Survey', 'WRITE')")
    @Transactional
    SurveyDto updateSurvey(@PathVariable UUID id, @Valid @RequestBody SurveyRequest r) {
        return SurveyDto.from(surveys.update(id, new SurveyData(r.title(), r.description(), r.purpose(), r.audience(),
                r.teachingAssignmentId(), r.opensAt(), r.closesAt(), r.anonymous(), r.questions())),
                surveys.responseCount(id), null);
    }

    @GetMapping("/canteen-menus")
    @PreAuthorize("@perm.can('CanteenMenu', 'READ')")
    Object menus(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(menuRepository, MENUS, m -> MenuDto.from(m, campus.reservedCount(m.getId())));
    }

    @PostMapping("/canteen-menus")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('CanteenMenu', 'CREATE')")
    MenuDto createMenu(@Valid @RequestBody MenuRequest r) {
        return MenuDto.from(campus.createMenu(r.menuDate(), r.mealType(), r.items(), r.price()), 0L);
    }

    @PutMapping("/canteen-menus/{id}")
    @PreAuthorize("@perm.can('CanteenMenu', 'WRITE')")
    @Transactional
    MenuDto updateMenu(@PathVariable UUID id, @Valid @RequestBody MenuRequest r) {
        return MenuDto.from(campus.updateMenu(id, r.menuDate(), r.mealType(), r.items(), r.price()),
                campus.reservedCount(id));
    }

    @GetMapping("/infirmary-visits")
    @PreAuthorize("@perm.can('InfirmaryVisit', 'READ')")
    Object visits(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(visitRepository, VISITS, VisitDto::from);
    }

    @PostMapping("/infirmary-visits")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('InfirmaryVisit', 'CREATE')")
    VisitDto recordVisit(@Valid @RequestBody VisitRequest r) {
        return VisitDto.from(campus.recordVisit(r.studentId(), r.visitedAt(), r.reason(), r.careGiven(),
                r.guardiansNotified(), r.followUp()));
    }

    @PutMapping("/infirmary-visits/{id}")
    @PreAuthorize("@perm.can('InfirmaryVisit', 'WRITE')")
    @Transactional
    VisitDto updateVisit(@PathVariable UUID id, @Valid @RequestBody VisitRequest r) {
        return VisitDto.from(campus.updateVisit(id, r.studentId(), r.visitedAt(), r.reason(), r.careGiven(),
                r.guardiansNotified(), r.followUp()));
    }

    @GetMapping("/entry-tickets")
    @PreAuthorize("@perm.can('EntryTicket', 'READ')")
    Object tickets(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(ticketRepository, TICKETS, TicketDto::from);
    }

    @PostMapping("/entry-tickets")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('EntryTicket', 'CREATE')")
    TicketDto issueTicket(@Valid @RequestBody TicketRequest r) {
        return TicketDto.from(campus.issueTicket(r.studentId(), r.reason(), r.validForDate(), r.note(),
                r.attendanceRecordId()));
    }

    @PutMapping("/entry-tickets/{id}")
    @PreAuthorize("@perm.can('EntryTicket', 'WRITE')")
    @Transactional
    TicketDto updateTicket(@PathVariable UUID id, @Valid @RequestBody TicketRequest r) {
        return TicketDto.from(campus.updateTicket(id, r.studentId(), r.reason(), r.validForDate(), r.note()));
    }

    @GetMapping("/access-points")
    @PreAuthorize("@perm.can('AccessPoint', 'READ')")
    Object accessPoints(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(accessPointRepository, ACCESS_POINTS, AccessPointDto::from);
    }

    @PostMapping("/access-points")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('AccessPoint', 'CREATE')")
    AccessPointDto createAccessPoint(@Valid @RequestBody AccessPointRequest r) {
        return AccessPointDto.from(campus.createAccessPoint(r.code(), r.name(), r.siteId()));
    }

    @PutMapping("/access-points/{id}")
    @PreAuthorize("@perm.can('AccessPoint', 'WRITE')")
    @Transactional
    AccessPointDto updateAccessPoint(@PathVariable UUID id, @Valid @RequestBody AccessPointRequest r) {
        return AccessPointDto.from(campus.updateAccessPoint(id, r.code(), r.name(), r.siteId()));
    }

    @GetMapping("/access-events")
    @PreAuthorize("@perm.can('AccessEvent', 'READ')")
    @Transactional(readOnly = true)
    Object accessEvents(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(accessEventRepository, ACCESS_EVENTS, AccessEventDto::from);
    }

    @PostMapping("/access-events")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('AccessEvent', 'CREATE')")
    @Transactional
    AccessEventDto recordAccess(@Valid @RequestBody AccessEventRequest r) {
        return AccessEventDto.from(campus.recordAccess(r.accessPointId(), r.personType(), r.personId(), r.direction(),
                r.method(), r.granted()));
    }
}
