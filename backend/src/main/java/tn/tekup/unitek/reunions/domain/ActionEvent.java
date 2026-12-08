package tn.tekup.unitek.reunions.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.UUID;
import org.hibernate.annotations.SQLRestriction;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** One line of an action's history: a change (old and new value), a comment with an optional file, a carry-over. */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "action_event", schema = "reunions")
public class ActionEvent extends TenantEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "action_id", nullable = false)
    private MeetingAction action;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ActionEventKind kind;

    private String oldValue;

    private String newValue;

    private String comment;

    private UUID fileId;

    private String fileName;

    private UUID meetingId;

    public MeetingAction getAction() {
        return action;
    }

    public void setAction(MeetingAction action) {
        this.action = action;
    }

    public ActionEventKind getKind() {
        return kind;
    }

    public void setKind(ActionEventKind kind) {
        this.kind = kind;
    }

    public String getOldValue() {
        return oldValue;
    }

    public void setOldValue(String oldValue) {
        this.oldValue = oldValue;
    }

    public String getNewValue() {
        return newValue;
    }

    public void setNewValue(String newValue) {
        this.newValue = newValue;
    }

    public String getComment() {
        return comment;
    }

    public void setComment(String comment) {
        this.comment = comment;
    }

    public UUID getFileId() {
        return fileId;
    }

    public void setFileId(UUID fileId) {
        this.fileId = fileId;
    }

    public String getFileName() {
        return fileName;
    }

    public void setFileName(String fileName) {
        this.fileName = fileName;
    }

    public UUID getMeetingId() {
        return meetingId;
    }

    public void setMeetingId(UUID meetingId) {
        this.meetingId = meetingId;
    }
}
