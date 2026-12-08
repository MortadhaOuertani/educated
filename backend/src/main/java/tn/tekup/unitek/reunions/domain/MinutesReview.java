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

/** A participant's answer to the minutes sent for validation. */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "minutes_review", schema = "reunions")
public class MinutesReview extends TenantEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "minutes_id", nullable = false)
    private MeetingMinutes minutes;

    @Column(nullable = false)
    private UUID userId;

    private int minutesVersion;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ReviewVerdict verdict;

    private String comment;

    public MeetingMinutes getMinutes() {
        return minutes;
    }

    public void setMinutes(MeetingMinutes minutes) {
        this.minutes = minutes;
    }

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public int getMinutesVersion() {
        return minutesVersion;
    }

    public void setMinutesVersion(int minutesVersion) {
        this.minutesVersion = minutesVersion;
    }

    public ReviewVerdict getVerdict() {
        return verdict;
    }

    public void setVerdict(ReviewVerdict verdict) {
        this.verdict = verdict;
    }

    public String getComment() {
        return comment;
    }

    public void setComment(String comment) {
        this.comment = comment;
    }
}
