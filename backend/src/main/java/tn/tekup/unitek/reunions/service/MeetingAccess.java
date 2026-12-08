package tn.tekup.unitek.reunions.service;

import java.util.List;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.reunions.domain.Meeting;
import tn.tekup.unitek.reunions.domain.MeetingParticipant;
import tn.tekup.unitek.reunions.domain.MeetingParticipantRepository;
import tn.tekup.unitek.shared.security.CurrentUser;
import tn.tekup.unitek.shared.security.Operation;
import tn.tekup.unitek.shared.security.Permissions;

/**
 * Who may do what on one meeting. Its organiser, its writer (rédacteur) and its participants are its members: they
 * see it. Others need the rights of their role, and never see a confidential meeting (administrators excepted).
 * The organiser manages the meeting; the writer and the organiser write the minutes; the organiser validates and
 * publishes them. A role can give the same powers on every non-confidential meeting (Meeting, MeetingMinutes,
 * Decision, MeetingAction rights).
 */
@Component
public class MeetingAccess {

    private final MeetingParticipantRepository participants;
    private final Permissions permissions;

    MeetingAccess(MeetingParticipantRepository participants, Permissions permissions) {
        this.participants = participants;
        this.permissions = permissions;
    }

    public boolean isOrganizer(CurrentUser me, Meeting m) {
        return me.userId().equals(m.getOrganizerUserId());
    }

    public boolean isWriter(CurrentUser me, Meeting m) {
        return me.userId().equals(m.getWriterUserId());
    }

    public boolean isParticipant(CurrentUser me, Meeting m) {
        return participantOf(me, m) != null;
    }

    public MeetingParticipant participantOf(CurrentUser me, Meeting m) {
        List<MeetingParticipant> all = participants.findAllByMeeting_IdOrderByCreatedAt(m.getId());
        return all.stream().filter(p -> me.userId().equals(p.getUserId())).findFirst().orElse(null);
    }

    public boolean isMember(CurrentUser me, Meeting m) {
        return isOrganizer(me, m) || isWriter(me, m) || isParticipant(me, m);
    }

    /** The rights of the role, on a meeting that is not confidential (administrators: on every meeting). */
    private boolean roleAllows(CurrentUser me, Meeting m, String type, Operation op) {
        if (me.administrative()) {
            return true;
        }
        return !m.isConfidential() && permissions.can(type, op);
    }

    public boolean canSee(CurrentUser me, Meeting m) {
        return isMember(me, m) || roleAllows(me, m, "Meeting", Operation.READ);
    }

    public boolean canManage(CurrentUser me, Meeting m) {
        return isOrganizer(me, m) || roleAllows(me, m, "Meeting", Operation.WRITE);
    }

    public boolean canWriteMinutes(CurrentUser me, Meeting m) {
        return isWriter(me, m) || isOrganizer(me, m) || roleAllows(me, m, "MeetingMinutes", Operation.WRITE);
    }

    public boolean canValidateMinutes(CurrentUser me, Meeting m) {
        return isOrganizer(me, m) || roleAllows(me, m, "MeetingMinutes", Operation.WRITE);
    }

    public boolean canManageDecisions(CurrentUser me, Meeting m) {
        return isWriter(me, m) || isOrganizer(me, m) || roleAllows(me, m, "Decision", Operation.WRITE);
    }

    public boolean canManageActions(CurrentUser me, Meeting m) {
        return isWriter(me, m) || isOrganizer(me, m) || roleAllows(me, m, "MeetingAction", Operation.WRITE);
    }

    /** May see the confidential documents of the meeting: its organiser, its writer, or whoever manages it. */
    public boolean canSeeConfidentialDocuments(CurrentUser me, Meeting m) {
        return isWriter(me, m) || canManage(me, m);
    }

    public void requireSee(CurrentUser me, Meeting m) {
        if (!canSee(me, m)) {
            throw new AccessDeniedException("Vous n'avez pas accès à cette réunion.");
        }
    }

    public void requireManage(CurrentUser me, Meeting m) {
        if (!canManage(me, m)) {
            throw new AccessDeniedException("Seul l'organisateur peut modifier cette réunion.");
        }
    }

    public void requireWriteMinutes(CurrentUser me, Meeting m) {
        if (!canWriteMinutes(me, m)) {
            throw new AccessDeniedException("Seul le rédacteur ou l'organisateur rédige le compte rendu.");
        }
    }

    public void requireValidateMinutes(CurrentUser me, Meeting m) {
        if (!canValidateMinutes(me, m)) {
            throw new AccessDeniedException("Seul l'organisateur valide et publie le compte rendu.");
        }
    }

    public void requireManageDecisions(CurrentUser me, Meeting m) {
        if (!canManageDecisions(me, m)) {
            throw new AccessDeniedException("Vous ne pouvez pas modifier les décisions de cette réunion.");
        }
    }

    public void requireManageActions(CurrentUser me, Meeting m) {
        if (!canManageActions(me, m)) {
            throw new AccessDeniedException("Vous ne pouvez pas modifier les actions de cette réunion.");
        }
    }

    public boolean can(String type, Operation op) {
        return permissions.can(type, op);
    }
}
