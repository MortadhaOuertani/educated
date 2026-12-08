package tn.tekup.unitek.reunions.web;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.communication.api.MeetingPeople;
import tn.tekup.unitek.parametrage.api.DepartmentInfo;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.reunions.domain.ActionEvent;
import tn.tekup.unitek.reunions.domain.ActionPriority;
import tn.tekup.unitek.reunions.domain.ActionStatus;
import tn.tekup.unitek.reunions.domain.AgendaItem;
import tn.tekup.unitek.reunions.domain.AgendaItemRepository;
import tn.tekup.unitek.reunions.domain.Attendance;
import tn.tekup.unitek.reunions.domain.Decision;
import tn.tekup.unitek.reunions.domain.DecisionRepository;
import tn.tekup.unitek.reunions.domain.DecisionStatus;
import tn.tekup.unitek.reunions.domain.EntryKind;
import tn.tekup.unitek.reunions.domain.LocationKind;
import tn.tekup.unitek.reunions.domain.Meeting;
import tn.tekup.unitek.reunions.domain.MeetingAction;
import tn.tekup.unitek.reunions.domain.MeetingActionRepository;
import tn.tekup.unitek.reunions.domain.MeetingCategory;
import tn.tekup.unitek.reunions.domain.MeetingDocument;
import tn.tekup.unitek.reunions.domain.MeetingDocumentRepository;
import tn.tekup.unitek.reunions.domain.MeetingLog;
import tn.tekup.unitek.reunions.domain.MeetingLogRepository;
import tn.tekup.unitek.reunions.domain.MeetingMinutes;
import tn.tekup.unitek.reunions.domain.MeetingParticipant;
import tn.tekup.unitek.reunions.domain.MeetingRepository;
import tn.tekup.unitek.reunions.domain.MeetingStatus;
import tn.tekup.unitek.reunions.domain.MeetingType;
import tn.tekup.unitek.reunions.domain.MinutesEntry;
import tn.tekup.unitek.reunions.domain.MinutesReview;
import tn.tekup.unitek.reunions.domain.MinutesStatus;
import tn.tekup.unitek.reunions.domain.ParticipantResponse;
import tn.tekup.unitek.reunions.domain.RaaTag;
import tn.tekup.unitek.reunions.domain.RaaTagRepository;
import tn.tekup.unitek.reunions.domain.Recurrence;
import tn.tekup.unitek.reunions.domain.ReviewVerdict;
import tn.tekup.unitek.reunions.domain.StructuralProject;
import tn.tekup.unitek.reunions.service.Ics;
import tn.tekup.unitek.reunions.service.MeetingAccess;
import tn.tekup.unitek.reunions.service.MeetingQueries;
import tn.tekup.unitek.reunions.service.MeetingService;
import tn.tekup.unitek.reunions.service.MinutesService;
import tn.tekup.unitek.shared.security.CurrentUser;

/** What the screens of the Réunions module receive. Names are read once per answer. */
@Component
public class ReunionsViews {

    public record TypeDto(UUID id, Long recordNumber, String code, String label, MeetingCategory category,
            String frequencyHint, String participantsHint, Integer retentionYears, boolean active) {
        static TypeDto from(MeetingType t) {
            return new TypeDto(t.getId(), t.getRecordNumber(), t.getCode(), t.getLabel(), t.getCategory(),
                    t.getFrequencyHint(), t.getParticipantsHint(), t.getRetentionYears(), t.isActive());
        }
    }

    public record ProjectDto(UUID id, Long recordNumber, String code, String name, String description,
            UUID ownerUserId, String ownerName, boolean active) {
    }

    public record TagDto(UUID id, Long recordNumber, String label, String description, boolean active) {
        static TagDto from(RaaTag t) {
            return new TagDto(t.getId(), t.getRecordNumber(), t.getLabel(), t.getDescription(), t.isActive());
        }
    }

    /**
     * A meeting in a list. status: as planned, or HELD once over. myRole: ORGANIZER, WRITER, PARTICIPANT or null.
     */
    public record MeetingRow(UUID id, Long recordNumber, String title, UUID typeId, String typeCode, String typeLabel,
            MeetingCategory category, LocalDate meetingDate, LocalTime startsAt, LocalTime endsAt,
            LocationKind locationKind, String location, String videoLink, MeetingStatus status,
            UUID organizerUserId, String organizerName, UUID writerUserId, String writerName, UUID projectId,
            String projectName, UUID departmentId, String departmentName, UUID academicYearId, boolean confidential,
            UUID seriesId, Recurrence recurrence, String myRole, ParticipantResponse myResponse,
            MinutesStatus minutesStatus, int participants, int accepted, int declined, int present) {
    }

    /** kind: "adm", "ens", "etu", or "ext" for a guest. */
    public record ParticipantDto(UUID id, UUID userId, String name, String kind, String email, boolean required,
            ParticipantResponse response, String responseNote, Instant respondedAt, Attendance attendance,
            String absenceReason) {
    }

    public record AgendaDto(UUID id, int position, String title, UUID presenterUserId, String presenterName,
            Integer durationMinutes, String notes) {
    }

    public record VersionDto(UUID id, int versionNumber, String fileName, String contentType, Long sizeBytes,
            Instant createdAt, String addedBy) {
    }

    public record DocumentDto(UUID documentKey, String title, UUID agendaItemId, boolean confidential,
            List<VersionDto> versions) {
    }

    public record EntryDto(UUID id, EntryKind kind, UUID agendaItemId, String text, List<UUID> tagIds,
            List<String> tags) {
    }

    public record ReviewDto(UUID id, UUID userId, String name, int minutesVersion, ReviewVerdict verdict,
            String comment, Instant createdAt) {
    }

    public record MinutesDto(UUID id, MinutesStatus status, int versionNumber, String summary, Instant submittedAt,
            Instant validatedAt, String validatedBy, Instant publishedAt, String writerName, List<EntryDto> entries,
            List<ReviewDto> reviews, boolean reviewedByMe) {
    }

    public record DecisionDto(UUID id, UUID meetingId, String meetingTitle, LocalDate meetingDate, String text,
            LocalDate decidedOn, DecisionStatus status, UUID projectId, String projectName, List<UUID> tagIds,
            List<String> tags, long pendingDays) {
    }

    public record ActionDto(UUID id, UUID meetingId, String meetingTitle, LocalDate meetingDate, UUID decisionId,
            String decisionText, UUID projectId, String projectName, String description, UUID ownerUserId,
            String ownerName, LocalDate dueDate, ActionPriority priority, ActionStatus status, boolean overdue,
            long ageDays, UUID followUpMeetingId, String followUpTitle, LocalDate followUpDate, List<UUID> tagIds,
            List<String> tags, Instant createdAt, Instant completedAt) {
    }

    public record EventDto(UUID id, String kind, String oldValue, String newValue, String comment, UUID fileId,
            String fileName, UUID meetingId, String by, Instant createdAt) {
    }

    public record LogDto(UUID id, String operation, String detail, String by, Instant createdAt) {
    }

    /** What the signed-in user may do on the meeting. */
    public record Flags(boolean canManage, boolean canWriteMinutes, boolean canValidateMinutes, boolean canReview,
            boolean canManageDecisions, boolean canManageActions, boolean isParticipant,
            boolean canSeeConfidentialDocuments, int seriesSize) {
    }

    public record MeetingDetail(MeetingRow meeting, String purpose, UUID roomId, String locationDetail,
            String cancelReason, String externalSource, List<ParticipantDto> participants, List<AgendaDto> agenda,
            List<DocumentDto> documents, MinutesDto minutes, List<DecisionDto> decisions, List<ActionDto> actions,
            List<ActionDto> carriedOver, List<LogDto> history, Flags flags) {
    }

    private final MeetingPeople people;
    private final ParametrageDirectory parametrage;
    private final MeetingService meetingService;
    private final MeetingQueries queries;
    private final MeetingAccess access;
    private final MinutesService minutesService;
    private final AgendaItemRepository agenda;
    private final MeetingDocumentRepository documents;
    private final DecisionRepository decisions;
    private final MeetingActionRepository actions;
    private final MeetingLogRepository logs;
    private final MeetingRepository meetings;
    private final RaaTagRepository tags;

    ReunionsViews(MeetingPeople people, ParametrageDirectory parametrage, MeetingService meetingService,
            MeetingQueries queries, MeetingAccess access, MinutesService minutesService, AgendaItemRepository agenda,
            MeetingDocumentRepository documents, DecisionRepository decisions, MeetingActionRepository actions,
            MeetingLogRepository logs, MeetingRepository meetings, RaaTagRepository tags) {
        this.people = people;
        this.parametrage = parametrage;
        this.meetingService = meetingService;
        this.queries = queries;
        this.access = access;
        this.minutesService = minutesService;
        this.agenda = agenda;
        this.documents = documents;
        this.decisions = decisions;
        this.actions = actions;
        this.logs = logs;
        this.meetings = meetings;
        this.tags = tags;
    }

    /** Names and labels read once for one answer. */
    public final class Names {
        private final Map<UUID, String> persons = new HashMap<>();
        private final Map<UUID, String> departments = new HashMap<>();
        private final Map<UUID, String> tagLabels = new HashMap<>();

        Names() {
            parametrage.departments().forEach(d -> departments.put(d.id(), d.code() + " · " + d.name()));
            tags.findAll().forEach(t -> tagLabels.put(t.getId(), t.getLabel()));
        }

        public String person(UUID userId) {
            return userId == null ? null : persons.computeIfAbsent(userId, people::nameOf);
        }

        public String department(UUID id) {
            return id == null ? null : departments.getOrDefault(id, "Département retiré");
        }

        List<String> tags(Collection<UUID> ids) {
            return ids.stream().map(id -> tagLabels.getOrDefault(id, "Tag retiré")).sorted().toList();
        }
    }

    public Names names() {
        return new Names();
    }

    public ProjectDto project(StructuralProject p, Names names) {
        return new ProjectDto(p.getId(), p.getRecordNumber(), p.getCode(), p.getName(), p.getDescription(),
                p.getOwnerUserId(), names.person(p.getOwnerUserId()), p.isActive());
    }

    public List<MeetingRow> rows(CurrentUser me, List<Meeting> list, Names names) {
        Map<UUID, List<MeetingParticipant>> participants = queries.participantsOf(list);
        Map<UUID, MeetingMinutes> minutes = queries.minutesOf(list);
        return list.stream().map(m -> row(me, m, participants.getOrDefault(m.getId(), List.of()),
                minutes.get(m.getId()), names)).toList();
    }

    public MeetingRow row(CurrentUser me, Meeting m, Names names) {
        return rows(me, List.of(m), names).getFirst();
    }

    private MeetingRow row(CurrentUser me, Meeting m, List<MeetingParticipant> invited, MeetingMinutes minutes,
            Names names) {
        MeetingParticipant mine = invited.stream().filter(p -> me.userId().equals(p.getUserId())).findFirst()
                .orElse(null);
        String role = me.userId().equals(m.getOrganizerUserId()) ? "ORGANIZER"
                : me.userId().equals(m.getWriterUserId()) ? "WRITER" : mine != null ? "PARTICIPANT" : null;
        MeetingType t = m.getType();
        return new MeetingRow(m.getId(), m.getRecordNumber(), m.getTitle(), t.getId(), t.getCode(), t.getLabel(),
                t.getCategory(), m.getMeetingDate(), m.getStartsAt(), m.getEndsAt(), m.getLocationKind(),
                meetingService.locationOf(m), m.getVideoLink(), MeetingQueries.statusOf(m), m.getOrganizerUserId(),
                names.person(m.getOrganizerUserId()), m.getWriterUserId(), names.person(m.getWriterUserId()),
                m.getProject() == null ? null : m.getProject().getId(),
                m.getProject() == null ? null : m.getProject().getCode() + " · " + m.getProject().getName(),
                m.getDepartmentId(), names.department(m.getDepartmentId()), m.getAcademicYearId(),
                m.isConfidential(), m.getSeriesId(), m.getRecurrence(), role, mine == null ? null : mine.getResponse(),
                minutes == null ? null : minutes.getStatus(), invited.size(),
                (int) invited.stream().filter(p -> p.getResponse() == ParticipantResponse.ACCEPTED).count(),
                (int) invited.stream().filter(p -> p.getResponse() == ParticipantResponse.DECLINED
                        || p.getResponse() == ParticipantResponse.UNAVAILABLE).count(),
                (int) invited.stream().filter(p -> p.getAttendance() == Attendance.PRESENT).count());
    }

    public MeetingDetail detail(CurrentUser me, Meeting m) {
        Names names = names();
        List<MeetingParticipant> invited = meetingService.participants(m.getId());
        boolean seeConfidential = access.canSeeConfidentialDocuments(me, m);
        List<ParticipantDto> participants = invited.stream().map(p -> participant(p, names)).toList();
        List<AgendaDto> items = agenda.findAllByMeeting_IdOrderByPosition(m.getId()).stream()
                .map(a -> agendaItem(a, names)).toList();
        Map<UUID, List<MeetingDocument>> byKey = new LinkedHashMap<>();
        documents.findAllByMeeting_IdOrderByTitleAscVersionNumberDesc(m.getId()).stream()
                .filter(d -> seeConfidential || !d.isConfidential())
                .forEach(d -> byKey.computeIfAbsent(d.getDocumentKey(), k -> new ArrayList<>()).add(d));
        List<DocumentDto> docs = byKey.values().stream().map(versions -> {
            MeetingDocument latest = versions.getFirst();
            return new DocumentDto(latest.getDocumentKey(), latest.getTitle(),
                    latest.getAgendaItem() == null ? null : latest.getAgendaItem().getId(), latest.isConfidential(),
                    versions.stream().map(v -> new VersionDto(v.getId(), v.getVersionNumber(), v.getFileName(),
                            v.getContentType(), v.getSizeBytes(), v.getCreatedAt(),
                            names.person(v.getCreatedByUserId()))).toList());
        }).toList();
        MinutesDto minutesDto = minutesService.of(m.getId()).map(mm -> minutes(me, m, mm, names)).orElse(null);
        List<DecisionDto> decisionDtos = decisions.findAllByMeeting_IdOrderByPosition(m.getId()).stream()
                .map(d -> decision(d, names)).toList();
        List<ActionDto> actionDtos = actions.findAllByMeeting_IdOrderByCreatedAt(m.getId()).stream()
                .map(a -> action(a, names)).toList();
        List<ActionDto> carried = actions.findAllByFollowUpMeeting_IdOrderByCreatedAt(m.getId()).stream()
                .map(a -> action(a, names)).toList();
        List<LogDto> history = logs.findAllByMeeting_IdOrderByCreatedAtDesc(m.getId()).stream()
                .map(l -> log(l, names)).toList();
        boolean participant = access.isParticipant(me, m);
        int seriesSize = m.getSeriesId() == null ? 1 : meetings.findAllBySeriesIdOrderByMeetingDate(m.getSeriesId())
                .size();
        Flags flags = new Flags(access.canManage(me, m), access.canWriteMinutes(me, m),
                access.canValidateMinutes(me, m),
                access.isMember(me, m) && minutesDto != null && minutesDto.status() == MinutesStatus.IN_REVIEW,
                access.canManageDecisions(me, m), access.canManageActions(me, m), participant, seeConfidential,
                seriesSize);
        return new MeetingDetail(rows(me, List.of(m), names).getFirst(), m.getPurpose(), m.getRoomId(),
                m.getLocationDetail(), m.getCancelReason(), m.getExternalSource(), participants, items, docs,
                minutesDto, decisionDtos, actionDtos, carried, history, flags);
    }

    public ParticipantDto participant(MeetingParticipant p, Names names) {
        boolean guest = p.getUserId() == null;
        return new ParticipantDto(p.getId(), p.getUserId(), guest ? p.getExternalName() : names.person(p.getUserId()),
                guest ? "ext" : people.roleOf(p.getUserId()),
                guest ? p.getExternalEmail() : people.emailOf(p.getUserId()).orElse(null), p.isRequired(),
                p.getResponse(), p.getResponseNote(), p.getRespondedAt(), p.getAttendance(), p.getAbsenceReason());
    }

    public AgendaDto agendaItem(AgendaItem a, Names names) {
        return new AgendaDto(a.getId(), a.getPosition(), a.getTitle(), a.getPresenterUserId(),
                names.person(a.getPresenterUserId()), a.getDurationMinutes(), a.getNotes());
    }

    public MinutesDto minutes(CurrentUser me, Meeting m, MeetingMinutes mm, Names names) {
        List<EntryDto> entries = minutesService.entries(mm).stream().map(e -> entry(e, names)).toList();
        List<MinutesReview> reviews = minutesService.reviews(mm);
        return new MinutesDto(mm.getId(), mm.getStatus(), mm.getVersionNumber(), mm.getSummary(), mm.getSubmittedAt(),
                mm.getValidatedAt(), names.person(mm.getValidatedByUserId()), mm.getPublishedAt(),
                names.person(m.getWriterUserId() == null ? m.getOrganizerUserId() : m.getWriterUserId()), entries,
                reviews.stream().map(r -> new ReviewDto(r.getId(), r.getUserId(), names.person(r.getUserId()),
                        r.getMinutesVersion(), r.getVerdict(), r.getComment(), r.getCreatedAt())).toList(),
                reviews.stream().anyMatch(r -> r.getUserId().equals(me.userId())
                        && r.getMinutesVersion() == mm.getVersionNumber()));
    }

    private EntryDto entry(MinutesEntry e, Names names) {
        return new EntryDto(e.getId(), e.getKind(), e.getAgendaItem() == null ? null : e.getAgendaItem().getId(),
                e.getText(), List.copyOf(e.getTagIds()), names.tags(e.getTagIds()));
    }

    public DecisionDto decision(Decision d, Names names) {
        Meeting m = d.getMeeting();
        long pending = d.getStatus() == DecisionStatus.PENDING
                ? ChronoUnit.DAYS.between(d.getDecidedOn(), LocalDate.now(Ics.ZONE)) : 0;
        return new DecisionDto(d.getId(), m.getId(), m.getTitle(), m.getMeetingDate(), d.getText(), d.getDecidedOn(),
                d.getStatus(), d.getProject() == null ? null : d.getProject().getId(),
                d.getProject() == null ? null : d.getProject().getCode() + " · " + d.getProject().getName(),
                List.copyOf(d.getTagIds()), names.tags(d.getTagIds()), pending);
    }

    public ActionDto action(MeetingAction a, Names names) {
        Meeting m = a.getMeeting();
        Meeting next = a.getFollowUpMeeting();
        long age = ChronoUnit.DAYS.between(a.getCreatedAt().atZone(Ics.ZONE).toLocalDate(), LocalDate.now(Ics.ZONE));
        return new ActionDto(a.getId(), m.getId(), m.getTitle(), m.getMeetingDate(),
                a.getDecision() == null ? null : a.getDecision().getId(),
                a.getDecision() == null ? null : a.getDecision().getText(),
                a.getProject() == null ? null : a.getProject().getId(),
                a.getProject() == null ? null : a.getProject().getCode() + " · " + a.getProject().getName(),
                a.getDescription(), a.getOwnerUserId(), names.person(a.getOwnerUserId()), a.getDueDate(),
                a.getPriority(), a.getStatus(), MeetingQueries.isOverdue(a), age,
                next == null ? null : next.getId(), next == null ? null : next.getTitle(),
                next == null ? null : next.getMeetingDate(), List.copyOf(a.getTagIds()), names.tags(a.getTagIds()),
                a.getCreatedAt(), a.getCompletedAt());
    }

    public EventDto event(ActionEvent e, Names names) {
        return new EventDto(e.getId(), e.getKind().name(), e.getOldValue(), e.getNewValue(), e.getComment(),
                e.getFileId(), e.getFileName(), e.getMeetingId(), names.person(e.getCreatedByUserId()),
                e.getCreatedAt());
    }

    private LogDto log(MeetingLog l, Names names) {
        return new LogDto(l.getId(), l.getOperation(), l.getDetail(), names.person(l.getUserId()), l.getCreatedAt());
    }

    /** Status labels for the exports. */
    public static String label(Enum<?> value) {
        if (value == null) {
            return "";
        }
        return switch (value.name()) {
            case "SCHEDULED" -> "Planifiée";
            case "POSTPONED" -> "Reportée";
            case "CANCELLED" -> "Annulée";
            case "HELD" -> "Tenue";
            case "DRAFT" -> "Brouillon";
            case "IN_REVIEW" -> "En validation";
            case "VALIDATED" -> value instanceof DecisionStatus ? "Validée" : "Validé";
            case "PUBLISHED" -> "Publié";
            case "PENDING" -> "En attente";
            case "IMPLEMENTED" -> "Mise en œuvre";
            case "TODO" -> "À faire";
            case "IN_PROGRESS" -> "En cours";
            case "DONE" -> "Terminée";
            case "BLOCKED" -> "Bloquée";
            case "HIGH" -> "Haute";
            case "MEDIUM" -> "Moyenne";
            case "LOW" -> "Basse";
            case "GOVERNANCE" -> "Gouvernance et pilotage";
            case "ACADEMIC" -> "Académique";
            case "ADMINISTRATIVE" -> "Administratif";
            case "OTHER" -> "Autre";
            case "POINT" -> "Point";
            case "OBSERVATION" -> "Observation";
            case "RECOMMENDATION" -> "Recommandation";
            case "ACHIEVEMENT" -> "Réalisation";
            case "ACCEPTED" -> "Confirmé";
            case "DECLINED" -> "Refusé";
            case "UNAVAILABLE" -> "Indisponible";
            case "PRESENT" -> "Présent";
            case "ABSENT" -> "Absent";
            case "EXCUSED" -> "Excusé";
            default -> value.name();
        };
    }

    public List<DepartmentInfo> departments() {
        return parametrage.departments();
    }

    public List<tn.tekup.unitek.parametrage.api.AcademicYearInfo> academicYears() {
        return parametrage.academicYears();
    }
}
