package tn.tekup.unitek.communication.domain;

import org.hibernate.annotations.SQLRestriction;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import tn.tekup.unitek.shared.domain.Audience;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** Actualité published to the apps. */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "news", schema = "communication")
public class News extends TenantEntity {

    @Column(nullable = false)
    private String title;

    @Column(columnDefinition = "text")
    private String body;

    private UUID coverImageFileId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private Audience audience;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private NewsStatus status;

    private UUID publishedByUserId;

    private Instant publishedAt;

    private Instant notifiedAt;

    /** Who sees it: "staff:all", "ens:lvl:{levelId}", "etu:cls:{classId}", "etu:{studentId}"… */
    @Column(columnDefinition = "text")
    private String targets;

    /** Shown in the apps from this day to the end date, both included. */
    private LocalDate startDate;

    private LocalDate endDate;

    @Column(length = 500)
    private String videoUrl;

    /** The short text of the phone notification; empty means the start of the description. */
    @Column(length = 140)
    private String notificationText;

    /** Notify the recipients when it goes online. */
    private boolean notify;

    /** The new actualité made when this expired one was republished. */
    private UUID republishedAsId;

    @OneToMany(mappedBy = "news", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<NewsAttachment> attachments = new ArrayList<>();

    public News() {
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getBody() {
        return body;
    }

    public void setBody(String body) {
        this.body = body;
    }

    public UUID getCoverImageFileId() {
        return coverImageFileId;
    }

    public void setCoverImageFileId(UUID coverImageFileId) {
        this.coverImageFileId = coverImageFileId;
    }

    public Audience getAudience() {
        return audience;
    }

    public void setAudience(Audience audience) {
        this.audience = audience;
    }

    public NewsStatus getStatus() {
        return status;
    }

    public void setStatus(NewsStatus status) {
        this.status = status;
    }

    public UUID getPublishedByUserId() {
        return publishedByUserId;
    }

    public void setPublishedByUserId(UUID publishedByUserId) {
        this.publishedByUserId = publishedByUserId;
    }

    public Instant getPublishedAt() {
        return publishedAt;
    }

    public void setPublishedAt(Instant publishedAt) {
        this.publishedAt = publishedAt;
    }

    public Instant getNotifiedAt() {
        return notifiedAt;
    }

    public void setNotifiedAt(Instant notifiedAt) {
        this.notifiedAt = notifiedAt;
    }

    public List<NewsAttachment> getAttachments() {
        return attachments;
    }

    public List<String> getTargets() {
        return Targets.split(targets);
    }

    public void setTargets(List<String> targets) {
        this.targets = Targets.join(targets);
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public void setStartDate(LocalDate startDate) {
        this.startDate = startDate;
    }

    public LocalDate getEndDate() {
        return endDate;
    }

    public void setEndDate(LocalDate endDate) {
        this.endDate = endDate;
    }

    public String getVideoUrl() {
        return videoUrl;
    }

    public void setVideoUrl(String videoUrl) {
        this.videoUrl = videoUrl;
    }

    public String getNotificationText() {
        return notificationText;
    }

    public void setNotificationText(String notificationText) {
        this.notificationText = notificationText;
    }

    public boolean isNotify() {
        return notify;
    }

    public void setNotify(boolean notify) {
        this.notify = notify;
    }

    public UUID getRepublishedAsId() {
        return republishedAsId;
    }

    public void setRepublishedAsId(UUID republishedAsId) {
        this.republishedAsId = republishedAsId;
    }

    /** Where it stands on that day: draft, scheduled, online or expired. */
    public NewsState stateOn(LocalDate day) {
        if (status != NewsStatus.PUBLISHED) {
            return NewsState.DRAFT;
        }
        if (startDate != null && day.isBefore(startDate)) {
            return NewsState.SCHEDULED;
        }
        if (endDate != null && day.isAfter(endDate)) {
            return NewsState.EXPIRED;
        }
        return NewsState.LIVE;
    }

}
