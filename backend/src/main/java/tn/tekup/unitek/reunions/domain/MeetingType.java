package tn.tekup.unitek.reunions.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import org.hibernate.annotations.SQLRestriction;
import tn.tekup.unitek.shared.domain.Activable;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** A kind of meeting (GOV-01 Comité de direction / COPIL); retentionYears: how long its meetings are kept. */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "meeting_type", schema = "reunions")
public class MeetingType extends TenantEntity implements Activable {

    @Column(nullable = false)
    private String code;

    @Column(nullable = false)
    private String label;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private MeetingCategory category;

    private String frequencyHint;

    private String participantsHint;

    private Integer retentionYears;

    private boolean active = true;

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }

    public MeetingCategory getCategory() {
        return category;
    }

    public void setCategory(MeetingCategory category) {
        this.category = category;
    }

    public String getFrequencyHint() {
        return frequencyHint;
    }

    public void setFrequencyHint(String frequencyHint) {
        this.frequencyHint = frequencyHint;
    }

    public String getParticipantsHint() {
        return participantsHint;
    }

    public void setParticipantsHint(String participantsHint) {
        this.participantsHint = participantsHint;
    }

    public Integer getRetentionYears() {
        return retentionYears;
    }

    public void setRetentionYears(Integer retentionYears) {
        this.retentionYears = retentionYears;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }
}
