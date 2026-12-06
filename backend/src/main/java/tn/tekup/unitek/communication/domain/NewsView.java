package tn.tekup.unitek.communication.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** One person opened one actualité (the first time only). */
@Entity
@Table(name = "news_view", schema = "communication")
public class NewsView extends TenantEntity {

    @Column(nullable = false)
    private UUID newsId;

    @Column(nullable = false)
    private UUID userId;

    @Column(nullable = false)
    private Instant viewedAt;

    public NewsView() {
    }

    public NewsView(UUID newsId, UUID userId, Instant viewedAt) {
        this.newsId = newsId;
        this.userId = userId;
        this.viewedAt = viewedAt;
    }

    public UUID getNewsId() {
        return newsId;
    }

    public UUID getUserId() {
        return userId;
    }

    public Instant getViewedAt() {
        return viewedAt;
    }
}
