package tn.tekup.unitek.reunions.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;
import org.hibernate.annotations.SQLRestriction;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** The secret address of a user's meetings calendar (iCalendar). */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "calendar_feed", schema = "reunions")
public class CalendarFeed extends TenantEntity {

    @Column(nullable = false)
    private UUID userId;

    @Column(nullable = false)
    private String token;

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public String getToken() {
        return token;
    }

    public void setToken(String token) {
        this.token = token;
    }
}
