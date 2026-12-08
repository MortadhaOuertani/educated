package tn.tekup.unitek.reunions.domain;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.hibernate.annotations.SQLRestriction;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** A line of the minutes, with its RAA tags. */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "minutes_entry", schema = "reunions")
public class MinutesEntry extends TenantEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "minutes_id", nullable = false)
    private MeetingMinutes minutes;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "agenda_item_id")
    private AgendaItem agendaItem;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private EntryKind kind;

    private int position;

    @Column(nullable = false)
    private String text;

    @ElementCollection
    @CollectionTable(name = "minutes_entry_tag", schema = "reunions", joinColumns = @JoinColumn(name = "entry_id"))
    @Column(name = "tag_id")
    private Set<UUID> tagIds = new HashSet<>();

    public MeetingMinutes getMinutes() {
        return minutes;
    }

    public void setMinutes(MeetingMinutes minutes) {
        this.minutes = minutes;
    }

    public AgendaItem getAgendaItem() {
        return agendaItem;
    }

    public void setAgendaItem(AgendaItem agendaItem) {
        this.agendaItem = agendaItem;
    }

    public EntryKind getKind() {
        return kind;
    }

    public void setKind(EntryKind kind) {
        this.kind = kind;
    }

    public int getPosition() {
        return position;
    }

    public void setPosition(int position) {
        this.position = position;
    }

    public String getText() {
        return text;
    }

    public void setText(String text) {
        this.text = text;
    }

    public Set<UUID> getTagIds() {
        return tagIds;
    }

    public void setTagIds(Set<UUID> tagIds) {
        this.tagIds = tagIds;
    }
}
