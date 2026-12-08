package tn.tekup.unitek.reunions.service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.reunions.domain.ActionStatus;
import tn.tekup.unitek.reunions.domain.AgendaItemRepository;
import tn.tekup.unitek.reunions.domain.Decision;
import tn.tekup.unitek.reunions.domain.DecisionRepository;
import tn.tekup.unitek.reunions.domain.DecisionStatus;
import tn.tekup.unitek.reunions.domain.Meeting;
import tn.tekup.unitek.reunions.domain.MeetingAction;
import tn.tekup.unitek.reunions.domain.MeetingActionRepository;
import tn.tekup.unitek.reunions.domain.MeetingCategory;
import tn.tekup.unitek.reunions.domain.MeetingMinutes;
import tn.tekup.unitek.reunions.domain.MeetingMinutesRepository;
import tn.tekup.unitek.reunions.domain.MeetingParticipant;
import tn.tekup.unitek.reunions.domain.MeetingParticipantRepository;
import tn.tekup.unitek.reunions.domain.MeetingRepository;
import tn.tekup.unitek.reunions.domain.MeetingStatus;
import tn.tekup.unitek.reunions.domain.MinutesEntryRepository;
import tn.tekup.unitek.reunions.domain.MinutesReviewRepository;
import tn.tekup.unitek.reunions.domain.MinutesStatus;
import tn.tekup.unitek.reunions.domain.ParticipantResponse;
import tn.tekup.unitek.shared.security.CurrentUser;
import tn.tekup.unitek.shared.security.Operation;

/**
 * Finding meetings: the lists and their filters, the search (title, date, participant, project, RAA tag, keyword in
 * the ordre du jour, minutes or decisions), the personal dashboard and the governance views of the managers.
 */
@Service
@Transactional(readOnly = true)
public class MeetingQueries {

    /**
     * The filters of the lists. scope: "mine" (meetings I organise, write or am invited to) or "all" (every meeting
     * my role lets me see). status: SCHEDULED, POSTPONED, CANCELLED or HELD (its time has passed).
     */
    public record Filter(String scope, LocalDate from, LocalDate to, UUID typeId, MeetingCategory category,
            UUID departmentId, UUID organizerUserId, UUID projectId, UUID tagId, MeetingStatus status,
            UUID academicYearId, UUID participantUserId, String q, MinutesStatus minutesStatus) {

        public static Filter mine() {
            return new Filter("mine", null, null, null, null, null, null, null, null, null, null, null, null, null);
        }
    }

    /** A meeting whose minutes are not validated yet, and for how many days since it took place. */
    public record LateMinutes(Meeting meeting, MinutesStatus minutesStatus, long days) {
    }

    /** Counts of a group of meetings (one type, department, organiser or project). */
    public record Group(String key, String label, int meetings, int held, int published, int pendingDecisions,
            int openActions, int overdueActions) {
    }

    private final MeetingRepository meetings;
    private final MeetingParticipantRepository participants;
    private final MeetingMinutesRepository minutes;
    private final MinutesReviewRepository reviews;
    private final MinutesEntryRepository entries;
    private final AgendaItemRepository agenda;
    private final DecisionRepository decisions;
    private final MeetingActionRepository actions;
    private final MeetingAccess access;

    MeetingQueries(MeetingRepository meetings, MeetingParticipantRepository participants,
            MeetingMinutesRepository minutes, MinutesReviewRepository reviews, MinutesEntryRepository entries,
            AgendaItemRepository agenda, DecisionRepository decisions, MeetingActionRepository actions,
            MeetingAccess access) {
        this.meetings = meetings;
        this.participants = participants;
        this.minutes = minutes;
        this.reviews = reviews;
        this.entries = entries;
        this.agenda = agenda;
        this.decisions = decisions;
        this.actions = actions;
        this.access = access;
    }

    /** Planned, postponed and cancelled as stored; a meeting whose end has passed is HELD (« tenue »). */
    public static MeetingStatus statusOf(Meeting m) {
        if (m.getStatus() == MeetingStatus.CANCELLED) {
            return MeetingStatus.CANCELLED;
        }
        LocalDateTime end = LocalDateTime.of(m.getMeetingDate(), m.getEndsAt());
        return end.isBefore(LocalDateTime.now(Ics.ZONE)) ? MeetingStatus.HELD : m.getStatus();
    }

    /** The meetings matching the filters that this user may see, the latest first. */
    public List<Meeting> search(CurrentUser me, Filter f) {
        boolean all = "all".equals(f.scope());
        if (all && !me.administrative() && !access.can("Meeting", Operation.READ)) {
            throw new AccessDeniedException("Votre rôle ne donne pas accès à toutes les réunions.");
        }
        Specification<Meeting> spec = (root, query, cb) -> cb.conjunction();
        if (f.from() != null) {
            spec = spec.and((r, q, cb) -> cb.greaterThanOrEqualTo(r.get("meetingDate"), f.from()));
        }
        if (f.to() != null) {
            spec = spec.and((r, q, cb) -> cb.lessThanOrEqualTo(r.get("meetingDate"), f.to()));
        }
        if (f.typeId() != null) {
            spec = spec.and((r, q, cb) -> cb.equal(r.get("type").get("id"), f.typeId()));
        }
        if (f.category() != null) {
            spec = spec.and((r, q, cb) -> cb.equal(r.get("type").get("category"), f.category()));
        }
        if (f.departmentId() != null) {
            spec = spec.and((r, q, cb) -> cb.equal(r.get("departmentId"), f.departmentId()));
        }
        if (f.organizerUserId() != null) {
            spec = spec.and((r, q, cb) -> cb.equal(r.get("organizerUserId"), f.organizerUserId()));
        }
        if (f.projectId() != null) {
            spec = spec.and((r, q, cb) -> cb.equal(r.get("project").get("id"), f.projectId()));
        }
        if (f.academicYearId() != null) {
            spec = spec.and((r, q, cb) -> cb.equal(r.get("academicYearId"), f.academicYearId()));
        }
        List<Meeting> found = meetings.findAll(spec);
        Map<UUID, List<MeetingParticipant>> people = participantsOf(found);
        Set<UUID> tagged = f.tagId() == null ? null : taggedMeetings(f.tagId());
        Set<UUID> matching = MeetingService.blank(f.q()) ? null : matching(f.q());
        Map<UUID, MeetingMinutes> minutesOf = f.minutesStatus() == null ? Map.of() : minutesOf(found);
        List<Meeting> result = new ArrayList<>();
        for (Meeting m : found) {
            List<MeetingParticipant> invited = people.getOrDefault(m.getId(), List.of());
            boolean member = isMember(me, m, invited);
            if (all ? !(member || me.administrative() || !m.isConfidential()) : !member) {
                continue;
            }
            if (f.participantUserId() != null && invited.stream()
                    .noneMatch(p -> f.participantUserId().equals(p.getUserId()))) {
                continue;
            }
            if (f.status() != null && statusOf(m) != f.status()) {
                continue;
            }
            if (tagged != null && !tagged.contains(m.getId())) {
                continue;
            }
            if (matching != null && !matching.contains(m.getId())) {
                continue;
            }
            if (f.minutesStatus() != null) {
                MeetingMinutes mm = minutesOf.get(m.getId());
                MinutesStatus st = mm == null ? null : mm.getStatus();
                if (st != f.minutesStatus()) {
                    continue;
                }
            }
            result.add(m);
        }
        result.sort(Comparator.comparing(Meeting::getMeetingDate).thenComparing(Meeting::getStartsAt).reversed());
        return result;
    }

    private static boolean isMember(CurrentUser me, Meeting m, List<MeetingParticipant> invited) {
        return me.userId().equals(m.getOrganizerUserId()) || me.userId().equals(m.getWriterUserId())
                || invited.stream().anyMatch(p -> me.userId().equals(p.getUserId()));
    }

    /** Meetings with this RAA tag on a line of their minutes, a decision or an action. */
    private Set<UUID> taggedMeetings(UUID tagId) {
        Set<UUID> ids = new HashSet<>(entries.meetingIdsTagged(tagId));
        ids.addAll(decisions.meetingIdsTagged(tagId));
        ids.addAll(actions.meetingIdsTagged(tagId));
        return ids;
    }

    /** Meetings whose title, purpose, ordre du jour, minutes or decisions contain the words. */
    private Set<UUID> matching(String q) {
        String pattern = "%" + q.trim().toLowerCase() + "%";
        Set<UUID> ids = new HashSet<>(agenda.meetingIdsMatching(pattern));
        ids.addAll(entries.meetingIdsMatching(pattern));
        ids.addAll(decisions.meetingIdsMatching(pattern));
        String needle = q.trim().toLowerCase();
        meetings.findAll().stream().filter(m -> contains(m.getTitle(), needle) || contains(m.getPurpose(), needle)
                || contains(m.getType().getCode(), needle) || contains(m.getType().getLabel(), needle))
                .forEach(m -> ids.add(m.getId()));
        return ids;
    }

    private static boolean contains(String text, String needle) {
        return text != null && text.toLowerCase().contains(needle);
    }

    public Map<UUID, List<MeetingParticipant>> participantsOf(List<Meeting> list) {
        Map<UUID, List<MeetingParticipant>> byMeeting = new HashMap<>();
        if (list.isEmpty()) {
            return byMeeting;
        }
        for (MeetingParticipant p : participants.findAllByMeeting_IdIn(ids(list))) {
            byMeeting.computeIfAbsent(p.getMeeting().getId(), k -> new ArrayList<>()).add(p);
        }
        return byMeeting;
    }

    public Map<UUID, MeetingMinutes> minutesOf(List<Meeting> list) {
        Map<UUID, MeetingMinutes> byMeeting = new HashMap<>();
        if (!list.isEmpty()) {
            minutes.findAllByMeeting_IdIn(ids(list)).forEach(m -> byMeeting.put(m.getMeeting().getId(), m));
        }
        return byMeeting;
    }

    private static List<UUID> ids(List<Meeting> list) {
        return list.stream().map(Meeting::getId).toList();
    }

    // ---- My dashboard ---------------------------------------------------------------------------------------------

    /** What the dashboard of one user shows. */
    public record Dashboard(List<Meeting> upcoming, List<Meeting> past, int organised, int invited,
            List<Meeting> toAnswer, List<Meeting> minutesToWrite, List<Meeting> minutesToReview,
            List<MeetingAction> myActions) {
    }

    public Dashboard dashboard(CurrentUser me) {
        List<Meeting> mine = search(me, Filter.mine());
        List<Meeting> upcoming = mine.stream().filter(m -> statusOf(m) != MeetingStatus.HELD
                && m.getStatus() != MeetingStatus.CANCELLED).sorted(Comparator.comparing(Meeting::getMeetingDate)
                .thenComparing(Meeting::getStartsAt)).toList();
        List<Meeting> past = mine.stream().filter(m -> statusOf(m) == MeetingStatus.HELD).limit(20).toList();
        int organised = (int) mine.stream().filter(m -> me.userId().equals(m.getOrganizerUserId())).count();
        Map<UUID, List<MeetingParticipant>> people = participantsOf(mine);
        List<Meeting> toAnswer = upcoming.stream().filter(m -> people.getOrDefault(m.getId(), List.of()).stream()
                .anyMatch(p -> me.userId().equals(p.getUserId()) && p.getResponse() == ParticipantResponse.PENDING))
                .toList();
        Map<UUID, MeetingMinutes> minutesOf = minutesOf(mine);
        List<Meeting> toWrite = mine.stream().filter(m -> statusOf(m) == MeetingStatus.HELD)
                .filter(m -> me.userId().equals(m.getWriterUserId())
                        || (m.getWriterUserId() == null && me.userId().equals(m.getOrganizerUserId())))
                .filter(m -> minutesOf.get(m.getId()) == null
                        || minutesOf.get(m.getId()).getStatus() == MinutesStatus.DRAFT)
                .toList();
        List<Meeting> toReview = mine.stream().filter(m -> {
            MeetingMinutes mm = minutesOf.get(m.getId());
            return mm != null && mm.getStatus() == MinutesStatus.IN_REVIEW && !me.userId().equals(m.getWriterUserId())
                    && reviews.findAllByMinutes_IdOrderByCreatedAt(mm.getId()).stream()
                            .noneMatch(r -> r.getUserId().equals(me.userId())
                                    && r.getMinutesVersion() == mm.getVersionNumber());
        }).toList();
        List<MeetingAction> myActions = actions.findAllByOwnerUserIdOrderByDueDate(me.userId()).stream()
                .filter(a -> a.getStatus() != ActionStatus.DONE).toList();
        return new Dashboard(upcoming, past, organised, mine.size() - organised, toAnswer, toWrite, toReview,
                myActions);
    }

    public static boolean isOverdue(MeetingAction a) {
        return a.getStatus() != ActionStatus.DONE && a.getDueDate().isBefore(LocalDate.now(Ics.ZONE));
    }

    // ---- Governance -----------------------------------------------------------------------------------------------

    /** What the managers follow, over the meetings matching the filters. */
    public record Governance(List<LateMinutes> lateMinutes, List<Decision> pendingDecisions,
            List<MeetingAction> openActions, List<Group> byType, List<Group> byDepartment, List<Group> byOrganizer,
            List<Group> byProject) {
    }

    /**
     * Meetings held without validated minutes (and since how long), decisions still pending (decided on or before
     * pendingSince when given), open actions, and the counts by type (comité), department, organiser and project.
     */
    public Governance governance(CurrentUser me, Filter filter, LocalDate pendingSince,
            Function<UUID, String> departmentName, Function<UUID, String> personName) {
        List<Meeting> list = search(me, new Filter("all", filter.from(), filter.to(), filter.typeId(),
                filter.category(), filter.departmentId(), filter.organizerUserId(), filter.projectId(),
                filter.tagId(), filter.status(), filter.academicYearId(), filter.participantUserId(), filter.q(),
                filter.minutesStatus()));
        LocalDate today = LocalDate.now(Ics.ZONE);
        Map<UUID, MeetingMinutes> minutesOf = minutesOf(list);
        List<LateMinutes> late = new ArrayList<>();
        for (Meeting m : list) {
            MeetingMinutes mm = minutesOf.get(m.getId());
            boolean validated = mm != null && (mm.getStatus() == MinutesStatus.VALIDATED
                    || mm.getStatus() == MinutesStatus.PUBLISHED);
            if (statusOf(m) == MeetingStatus.HELD && !validated) {
                late.add(new LateMinutes(m, mm == null ? null : mm.getStatus(),
                        ChronoUnit.DAYS.between(m.getMeetingDate(), today)));
            }
        }
        late.sort(Comparator.comparingLong(LateMinutes::days).reversed());
        List<Decision> allDecisions = list.isEmpty() ? List.of() : decisions.findAllByMeeting_IdIn(ids(list));
        List<Decision> pending = allDecisions.stream().filter(d -> d.getStatus() == DecisionStatus.PENDING)
                .filter(d -> pendingSince == null || !d.getDecidedOn().isAfter(pendingSince))
                .sorted(Comparator.comparing(Decision::getDecidedOn)).toList();
        List<MeetingAction> allActions = list.isEmpty() ? List.of() : actions.findAllByMeeting_IdIn(ids(list));
        List<MeetingAction> open = allActions.stream().filter(a -> a.getStatus() != ActionStatus.DONE)
                .sorted(Comparator.comparing(MeetingAction::getDueDate)).toList();
        return new Governance(late, pending, open,
                groups(list, minutesOf, allDecisions, allActions, m -> m.getType().getId().toString(),
                        m -> m.getType().getCode() + " · " + m.getType().getLabel()),
                groups(list, minutesOf, allDecisions, allActions,
                        m -> m.getDepartmentId() == null ? "" : m.getDepartmentId().toString(),
                        m -> m.getDepartmentId() == null ? "Sans département" : departmentName.apply(m.getDepartmentId())),
                groups(list, minutesOf, allDecisions, allActions, m -> m.getOrganizerUserId().toString(),
                        m -> personName.apply(m.getOrganizerUserId())),
                groups(list, minutesOf, allDecisions, allActions,
                        m -> m.getProject() == null ? "" : m.getProject().getId().toString(),
                        m -> m.getProject() == null ? "Sans projet" : m.getProject().getCode() + " · "
                                + m.getProject().getName()));
    }

    private static List<Group> groups(List<Meeting> list, Map<UUID, MeetingMinutes> minutesOf,
            List<Decision> allDecisions, List<MeetingAction> allActions, Function<Meeting, String> key,
            Function<Meeting, String> label) {
        Map<String, List<Meeting>> byKey = new LinkedHashMap<>();
        list.forEach(m -> byKey.computeIfAbsent(key.apply(m), k -> new ArrayList<>()).add(m));
        List<Group> groups = new ArrayList<>();
        byKey.forEach((k, meetingsOfGroup) -> {
            Set<UUID> ids = new HashSet<>(ids(meetingsOfGroup));
            int held = (int) meetingsOfGroup.stream().filter(m -> statusOf(m) == MeetingStatus.HELD).count();
            int published = (int) meetingsOfGroup.stream().filter(m -> minutesOf.get(m.getId()) != null
                    && minutesOf.get(m.getId()).getStatus() == MinutesStatus.PUBLISHED).count();
            int pending = (int) allDecisions.stream().filter(d -> ids.contains(d.getMeeting().getId())
                    && d.getStatus() == DecisionStatus.PENDING).count();
            List<MeetingAction> groupActions = allActions.stream()
                    .filter(a -> ids.contains(a.getMeeting().getId()) && a.getStatus() != ActionStatus.DONE).toList();
            int overdue = (int) groupActions.stream().filter(MeetingQueries::isOverdue).count();
            groups.add(new Group(k, label.apply(meetingsOfGroup.getFirst()), meetingsOfGroup.size(), held, published,
                    pending, groupActions.size(), overdue));
        });
        groups.sort(Comparator.comparing(Group::meetings).reversed());
        return groups;
    }

    /** The actions the user may see (all, with MeetingAction rights), with the filters of the actions page. */
    public List<MeetingAction> actions(CurrentUser me, boolean all, UUID ownerUserId, ActionStatus status,
            boolean overdueOnly, UUID projectId) {
        List<MeetingAction> list;
        if (all) {
            if (!me.administrative() && !access.can("MeetingAction", Operation.READ)) {
                throw new AccessDeniedException("Votre rôle ne donne pas accès à toutes les actions.");
            }
            list = actions.findAll().stream().filter(a -> me.administrative() || !a.getMeeting().isConfidential()
                    || me.userId().equals(a.getOwnerUserId()) || access.isMember(me, a.getMeeting())).toList();
        } else {
            list = actions.findAllByOwnerUserIdOrderByDueDate(me.userId());
        }
        return list.stream()
                .filter(a -> ownerUserId == null || ownerUserId.equals(a.getOwnerUserId()))
                .filter(a -> status == null || status == a.getStatus())
                .filter(a -> !overdueOnly || isOverdue(a))
                .filter(a -> projectId == null || (a.getProject() != null && projectId.equals(a.getProject().getId())))
                .sorted(Comparator.comparing(MeetingAction::getDueDate)).toList();
    }

    /** The decisions of the meetings the user may see, with the filters of the decisions page. */
    public List<Decision> decisions(CurrentUser me, DecisionStatus status, UUID projectId, UUID tagId,
            LocalDate from, LocalDate to) {
        if (!me.administrative() && !access.can("Decision", Operation.READ)) {
            throw new AccessDeniedException("Votre rôle ne donne pas accès aux décisions.");
        }
        List<Meeting> visible = search(me, new Filter("all", from, to, null, null, null, null, null, null, null,
                null, null, null, null));
        if (visible.isEmpty()) {
            return List.of();
        }
        return decisions.findAllByMeeting_IdIn(ids(visible)).stream()
                .filter(d -> status == null || d.getStatus() == status)
                .filter(d -> projectId == null || (d.getProject() != null && projectId.equals(d.getProject().getId())))
                .filter(d -> tagId == null || d.getTagIds().contains(tagId))
                .sorted(Comparator.comparing(Decision::getDecidedOn).reversed()).toList();
    }
}
