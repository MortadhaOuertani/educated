package tn.tekup.unitek.reunions.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import org.hibernate.annotations.SQLRestriction;
import tn.tekup.unitek.shared.domain.Activable;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** A tag for the annual activity report (« À intégrer au RAA »). */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "raa_tag", schema = "reunions")
public class RaaTag extends TenantEntity implements Activable {

    @Column(nullable = false)
    private String label;

    private String description;

    private boolean active = true;

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }
}
