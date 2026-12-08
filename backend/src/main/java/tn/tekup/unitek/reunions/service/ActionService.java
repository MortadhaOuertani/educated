package tn.tekup.unitek.reunions.service;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import tn.tekup.unitek.communication.api.MeetingNotices;
import tn.tekup.unitek.communication.api.MeetingPeople;
import tn.tekup.unitek.reunions.domain.ActionEvent;
import tn.tekup.unitek.reunions.domain.ActionEventKind;
import tn.tekup.unitek.reunions.domain.ActionEventRepository;
import tn.tekup.unitek.reunions.domain.ActionPriority;
import tn.tekup.unitek.reunions.domain.ActionStatus;
import tn.tekup.unitek.reunions.domain.Decision;
import tn.tekup.unitek.reunions.domain.DecisionRepository;
import tn.tekup.unitek.reunions.domain.DecisionStatus;
import tn.tekup.unitek.reunions.domain.Meeting;
import tn.tekup.unitek.reunions.domain.MeetingAction;
import tn.tekup.unitek.reunions.domain.MeetingActionRepository;
import tn.tekup.unitek.reunions.domain.MeetingStatus;
import tn.tekup.unitek.reunions.domain.RaaTagRepository;
import tn.tekup.unitek.reunions.domain.StructuralProject;
import tn.tekup.unitek.reunions.domain.StructuralProjectRepository;
import tn.tekup.unitek.shared.files.FileStorage;
import tn.tekup.unitek.shared.files.StoredFile;
import tn.tekup.unitek.shared.security.CurrentUser;
import tn.tekup.unitek.shared.security.Operation;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/**
 * Decisions (en attente, validée, mise en œuvre) and the actions that carry them out. Every change of an action's
 * owner, due date, priority or status is kept in its history, with the comments (and files) about its progress; an
 * action can be carried over to a later meeting, where it is followed up.
 */
@Service
@Transactional
public class ActionService {

    public record DecisionData(String text, LocalDate decidedOn, DecisionStatus status, UUID projectId,
            List<UUID> tagIds) {
    }

    public record ActionData(String description, UUID ownerUserId, LocalDate dueDate, ActionPriority priority,
            ActionStatus status, UUID decisionId, UUID projectId, List<UUID> tagIds) {
    }

    private final MeetingService meetings;
    private final MeetingAccess access;
    private final DecisionRepository decisions;
    private final MeetingActionRepository actions;
    private final ActionEventRepository events;
    private final StructuralProjectRepository projects;
    private final RaaTagRepository tags;
    private final MeetingNotices notices;
    private final MeetingPeople people;
    private final FileStorage files;

    ActionService(MeetingService meetings, MeetingAccess access, DecisionRepository decisions,
            MeetingActionRepository actions, ActionEventRepository events, StructuralProjectRepository projects,
            RaaTagRepository tags, MeetingNotices notices, MeetingPeople people, FileStorage files) {
        this.meetings = meetings;
        this.access = access;
        this.decisions = decisions;
        this.actions = actions;
        this.events = events;
        this.projects = projects;
        this.tags = tags;
        this.notices = notices;
        this.people = people;
        this.files = files;
    }

    // ---- Decisions ------------------------------------------------------------------------------------------------

    public Decision addDecision(CurrentUser me, UUID meetingId, DecisionData data) {
        Meeting m = meetings.meeting(meetingId);
        access.requireManageDecisions(me, m);
        Decision d = new Decision();
        d.setMeeting(m);
        d.setPosition(decisions.findAllByMeeting_IdOrderByPosition(meetingId).size());
        applyDecision(d, m, data);
        meetings.log(m, "DECISION", "Décision ajoutée : " + d.getText());
        return decisions.save(d);
    }

    public Decision updateDecision(CurrentUser me, UUID decisionId, DecisionData data) {
        Decision d = decision(decisionId);
        access.requireManageDecisions(me, d.getMeeting());
        DecisionStatus before = d.getStatus();
        applyDecision(d, d.getMeeting(), data);
        if (before != d.getStatus()) {
            meetings.log(d.getMeeting(), "DECISION", "Décision « " + d.getText() + " » : " + label(d.getStatus()));
        }
        return d;
    }

    public void deleteDecision(CurrentUser me, UUID decisionId) {
        Decision d = decision(decisionId);
        access.requireManageDecisions(me, d.getMeeting());
        if (actions.findAllByMeeting_IdOrderByCreatedAt(d.getMeeting().getId()).stream()
                .anyMatch(a -> a.getDecision() != null && a.getDecision().getId().equals(decisionId))) {
            throw new BusinessRuleException("decision.hasActions", "Des actions découlent de cette décision.");
        }
        d.archive();
        meetings.log(d.getMeeting(), "DECISION", "Décision retirée : " + d.getText());
    }

    private void applyDecision(Decision d, Meeting m, DecisionData data) {
        if (MeetingService.blank(data.text())) {
            throw new BusinessRuleException("decision.text", "Écrivez la décision.");
        }
        d.setText(data.text().trim());
        d.setDecidedOn(data.decidedOn() == null ? m.getMeetingDate() : data.decidedOn());
        d.setStatus(data.status() == null ? DecisionStatus.PENDING : data.status());
        d.setProject(project(data.projectId(), m));
        d.getTagIds().clear();
        d.getTagIds().addAll(checkTags(data.tagIds()));
    }

    public Decision decision(UUID id) {
        return decisions.findById(id).orElseThrow(() -> new NotFoundException("Decision", id));
    }

    // ---- Actions --------------------------------------------------------------------------------------------------

    /** A new action, given to a participant of the meeting, who is told. */
    public MeetingAction addAction(CurrentUser me, UUID meetingId, ActionData data) {
        Meeting m = meetings.meeting(meetingId);
        if (!access.canManageActions(me, m) && !access.can("MeetingAction", Operation.CREATE)) {
            access.requireManageActions(me, m);
        }
        if (m.getStatus() == MeetingStatus.CANCELLED) {
            throw new BusinessRuleException("meeting.cancelled", "Cette réunion est annulée.");
        }
        MeetingAction a = new MeetingAction();
        a.setMeeting(m);
        a.setStatus(data.status() == null ? ActionStatus.TODO : data.status());
        a.setPriority(data.priority() == null ? ActionPriority.MEDIUM : data.priority());
        a.setDescription(text(data.description()));
        a.setOwnerUserId(owner(m, data.ownerUserId()));
        a.setDueDate(due(data.dueDate()));
        a.setDecision(data.decisionId() == null ? null : decisionOf(m, data.decisionId()));
        a.setProject(project(data.projectId(), m));
        a.getTagIds().addAll(checkTags(data.tagIds()));
        if (a.getStatus() == ActionStatus.DONE) {
            a.setCompletedAt(Instant.now());
        }
        MeetingAction saved = actions.save(a);
        event(saved, ActionEventKind.CREATED, null, people.nameOf(saved.getOwnerUserId()), null, null, null);
        meetings.log(m, "ACTION", "Action ajoutée : " + saved.getDescription());
        tellOwner(me, saved, "Nouvelle action pour vous");
        return saved;
    }

    /** Changes an action; each change of owner, due date, priority or status goes to its history. */
    public MeetingAction updateAction(CurrentUser me, UUID actionId, ActionData data) {
        MeetingAction a = action(actionId);
        access.requireManageActions(me, a.getMeeting());
        UUID owner = owner(a.getMeeting(), data.ownerUserId());
        if (!owner.equals(a.getOwnerUserId())) {
            event(a, ActionEventKind.OWNER, people.nameOf(a.getOwnerUserId()), people.nameOf(owner), null, null, null);
            a.setOwnerUserId(owner);
            tellOwner(me, a, "Action qui vous est confiée");
        }
        LocalDate dueDate = due(data.dueDate());
        if (!dueDate.equals(a.getDueDate())) {
            event(a, ActionEventKind.DUE_DATE, a.getDueDate().toString(), dueDate.toString(), null, null, null);
            a.setDueDate(dueDate);
            a.setLastReminderAt(null);
        }
        ActionPriority priority = data.priority() == null ? a.getPriority() : data.priority();
        if (priority != a.getPriority()) {
            event(a, ActionEventKind.PRIORITY, a.getPriority().name(), priority.name(), null, null, null);
            a.setPriority(priority);
        }
        if (data.status() != null && data.status() != a.getStatus()) {
            changeStatus(a, data.status(), null);
        }
        a.setDescription(text(data.description()));
        a.setDecision(data.decisionId() == null ? null : decisionOf(a.getMeeting(), data.decisionId()));
        a.setProject(project(data.projectId(), a.getMeeting()));
        a.getTagIds().clear();
        a.getTagIds().addAll(checkTags(data.tagIds()));
        return a;
    }

    /** Its owner (or whoever manages the actions) says where it stands, with an optional comment. */
    public MeetingAction setStatus(CurrentUser me, UUID actionId, ActionStatus status, String comment) {
        MeetingAction a = action(actionId);
        if (!me.userId().equals(a.getOwnerUserId())) {
            access.requireManageActions(me, a.getMeeting());
        }
        if (status == null) {
            throw new BusinessRuleException("action.status", "Choisissez un statut.");
        }
        if (status != a.getStatus()) {
            changeStatus(a, status, MeetingService.trim(comment));
            if (!me.userId().equals(a.getMeeting().getOrganizerUserId())) {
                notices.notify(List.of(a.getMeeting().getOrganizerUserId()), "Action « " + a.getDescription()
                        + " » : " + label(status), people.nameOf(me.userId()), "MeetingAction", a.getId(),
                        MeetingService.link(a.getMeeting()));
            }
        }
        return a;
    }

    private void changeStatus(MeetingAction a, ActionStatus status, String comment) {
        event(a, ActionEventKind.STATUS, a.getStatus().name(), status.name(), comment, null, null);
        a.setStatus(status);
        a.setCompletedAt(status == ActionStatus.DONE ? Instant.now() : null);
    }

    /** A comment on the progress, with an optional file. Its owner and the members of the meeting may comment. */
    public ActionEvent comment(CurrentUser me, UUID actionId, String comment, MultipartFile file) {
        MeetingAction a = action(actionId);
        if (!me.userId().equals(a.getOwnerUserId()) && !access.isMember(me, a.getMeeting())) {
            access.requireManageActions(me, a.getMeeting());
        }
        if (MeetingService.blank(comment) && (file == null || file.isEmpty())) {
            throw new BusinessRuleException("action.comment", "Écrivez un commentaire ou joignez un fichier.");
        }
        UUID fileId = null;
        String fileName = null;
        if (file != null && !file.isEmpty()) {
            fileId = files.store(file, FileStorage.MAX_MATERIAL_BYTES, FileStorage.DOCUMENT_TYPES);
            StoredFile stored = files.get(fileId);
            fileName = stored == null ? file.getOriginalFilename() : stored.getOriginalName();
        }
        return event(a, ActionEventKind.COMMENT, null, null, MeetingService.trim(comment), fileId, fileName);
    }

    /**
     * Carries the action over to a later meeting, where it is followed up; its history stays with it. The action is
     * shown in both meetings.
     */
    public MeetingAction carryOver(CurrentUser me, UUID actionId, UUID followUpMeetingId) {
        MeetingAction a = action(actionId);
        access.requireManageActions(me, a.getMeeting());
        Meeting target = meetings.meeting(followUpMeetingId);
        access.requireSee(me, target);
        Meeting from = a.getFollowUpMeeting() == null ? a.getMeeting() : a.getFollowUpMeeting();
        if (target.getId().equals(from.getId()) || !target.getMeetingDate().isAfter(from.getMeetingDate())
                || target.getStatus() == MeetingStatus.CANCELLED) {
            throw new BusinessRuleException("action.carryOver", "Choisissez une réunion qui suit, non annulée.");
        }
        if (a.getStatus() == ActionStatus.DONE) {
            throw new BusinessRuleException("action.done", "Cette action est terminée.");
        }
        event(a, ActionEventKind.CARRIED_OVER, from.getTitle() + " (" + from.getMeetingDate() + ")",
                target.getTitle() + " (" + target.getMeetingDate() + ")", null, null, null, target.getId());
        a.setFollowUpMeeting(target);
        meetings.log(target, "ACTION", "Action reportée depuis « " + from.getTitle() + " » : " + a.getDescription());
        meetings.log(from, "ACTION", "Action reportée vers « " + target.getTitle() + " » : " + a.getDescription());
        return a;
    }

    public MeetingAction action(UUID id) {
        return actions.findById(id).orElseThrow(() -> new NotFoundException("MeetingAction", id));
    }

    /** May see this action: its owner, or someone who sees its meeting (or the meeting it was carried over to). */
    public boolean canSee(CurrentUser me, MeetingAction a) {
        return me.userId().equals(a.getOwnerUserId()) || access.canSee(me, a.getMeeting())
                || (a.getFollowUpMeeting() != null && access.canSee(me, a.getFollowUpMeeting()));
    }

    @Transactional(readOnly = true)
    public List<ActionEvent> history(CurrentUser me, UUID actionId) {
        MeetingAction a = action(actionId);
        if (!canSee(me, a)) {
            access.requireSee(me, a.getMeeting());
        }
        return events.findAllByAction_IdOrderByCreatedAt(actionId);
    }

    /** A short-lived link to a file joined to a comment. */
    @Transactional(readOnly = true)
    public String fileLink(CurrentUser me, UUID actionId, UUID eventId) {
        MeetingAction a = action(actionId);
        if (!canSee(me, a)) {
            access.requireSee(me, a.getMeeting());
        }
        ActionEvent e = events.findById(eventId).filter(x -> x.getAction().getId().equals(actionId)
                && x.getFileId() != null).orElseThrow(() -> new NotFoundException("ActionEvent", eventId));
        return files.downloadUrl(e.getFileId(), java.time.Duration.ofMinutes(10));
    }

    /** Tells the owner of an overdue action, at most every three days; returns whether they were told. */
    public boolean remindIfOverdue(MeetingAction a, LocalDate today) {
        if (a.getStatus() == ActionStatus.DONE || !a.getDueDate().isBefore(today)) {
            return false;
        }
        if (a.getLastReminderAt() != null
                && a.getLastReminderAt().isAfter(Instant.now().minus(java.time.Duration.ofDays(3)))) {
            return false;
        }
        a.setLastReminderAt(Instant.now());
        notices.notify(List.of(a.getOwnerUserId()), "Action en retard : " + a.getDescription(),
                "Échéance dépassée le " + a.getDueDate() + " · " + a.getMeeting().getTitle(), "MeetingAction",
                a.getId(), MeetingService.link(a.getMeeting()));
        people.emailOf(a.getOwnerUserId()).ifPresent(email -> notices.mail(List.of(new MeetingNotices.Mail(email,
                "Action en retard : " + a.getDescription(), "L'action « " + a.getDescription()
                        + " » (réunion « " + a.getMeeting().getTitle() + " ») devait être terminée le "
                        + a.getDueDate() + ".\nMettez à jour son avancement dans Educated (Réunions > Actions).\n",
                null, null))));
        return true;
    }

    private ActionEvent event(MeetingAction a, ActionEventKind kind, String oldValue, String newValue,
            String comment, UUID fileId, String fileName) {
        return event(a, kind, oldValue, newValue, comment, fileId, fileName, null);
    }

    private ActionEvent event(MeetingAction a, ActionEventKind kind, String oldValue, String newValue,
            String comment, UUID fileId, String fileName, UUID meetingId) {
        ActionEvent e = new ActionEvent();
        e.setAction(a);
        e.setKind(kind);
        e.setOldValue(oldValue);
        e.setNewValue(newValue);
        e.setComment(comment);
        e.setFileId(fileId);
        e.setFileName(fileName);
        e.setMeetingId(meetingId);
        return events.save(e);
    }

    private void tellOwner(CurrentUser me, MeetingAction a, String title) {
        if (!a.getOwnerUserId().equals(me.userId())) {
            notices.notify(List.of(a.getOwnerUserId()), title + " : " + a.getDescription(),
                    "Échéance le " + a.getDueDate() + " · " + a.getMeeting().getTitle(), "MeetingAction", a.getId(),
                    MeetingService.link(a.getMeeting()));
        }
    }

    /** The owner must take part in the meeting (participant, organiser or writer). */
    private UUID owner(Meeting m, UUID ownerUserId) {
        if (ownerUserId == null) {
            throw new BusinessRuleException("action.owner", "Choisissez le responsable de l'action.");
        }
        if (!meetings.memberIds(m).contains(ownerUserId)) {
            throw new BusinessRuleException("action.ownerNotParticipant",
                    "Le responsable doit être un participant de la réunion.");
        }
        return ownerUserId;
    }

    private static LocalDate due(LocalDate dueDate) {
        if (dueDate == null) {
            throw new BusinessRuleException("action.dueDate", "Indiquez l'échéance de l'action.");
        }
        return dueDate;
    }

    private static String text(String description) {
        if (MeetingService.blank(description)) {
            throw new BusinessRuleException("action.description", "Décrivez l'action.");
        }
        return description.trim();
    }

    private Decision decisionOf(Meeting m, UUID decisionId) {
        Decision d = decision(decisionId);
        if (!d.getMeeting().getId().equals(m.getId())) {
            throw new NotFoundException("Decision", decisionId);
        }
        return d;
    }

    /** The project chosen, or the meeting's. */
    private StructuralProject project(UUID projectId, Meeting m) {
        if (projectId == null) {
            return m.getProject();
        }
        return projects.findById(projectId).orElseThrow(() -> new NotFoundException("StructuralProject", projectId));
    }

    private List<UUID> checkTags(List<UUID> tagIds) {
        List<UUID> ids = tagIds == null ? List.of() : tagIds.stream().distinct().toList();
        for (UUID id : ids) {
            if (!tags.existsById(id)) {
                throw new NotFoundException("RaaTag", id);
            }
        }
        return ids;
    }

    public static String label(DecisionStatus s) {
        return switch (s) {
            case PENDING -> "en attente";
            case VALIDATED -> "validée";
            case IMPLEMENTED -> "mise en œuvre";
        };
    }

    public static String label(ActionStatus s) {
        return switch (s) {
            case TODO -> "à faire";
            case IN_PROGRESS -> "en cours";
            case DONE -> "terminée";
            case BLOCKED -> "bloquée";
            case POSTPONED -> "reportée";
        };
    }
}
