package tn.tekup.unitek.emploidutemps.domain;

import tn.tekup.unitek.shared.domain.Activable;
import org.hibernate.annotations.SQLRestriction;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import tn.tekup.unitek.shared.domain.SessionType;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** A type of session (type de séance), e.g. Cours intégré: its colour and its category (cours, TD, TP, projet). */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "session_kind", schema = "emploidutemps")
public class SessionKind extends TenantEntity implements Activable {

    @Column(nullable = false, length = 80)
    private String name;

    /** "#b5179e". */
    @Column(nullable = false, length = 7)
    private String color;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private SessionType category;

    private boolean active = true;

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getColor() {
        return color;
    }

    public void setColor(String color) {
        this.color = color;
    }

    public SessionType getCategory() {
        return category;
    }

    public void setCategory(SessionType category) {
        this.category = category;
    }

    @Override
    public boolean isActive() {
        return active;
    }

    @Override
    public void setActive(boolean active) {
        this.active = active;
    }
}
