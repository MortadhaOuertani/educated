package tn.tekup.unitek.reunions.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;
import org.hibernate.annotations.SQLRestriction;
import tn.tekup.unitek.shared.domain.Activable;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** A structural project of the establishment, followed through its meetings, decisions and actions. */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "structural_project", schema = "reunions")
public class StructuralProject extends TenantEntity implements Activable {

    @Column(nullable = false)
    private String code;

    @Column(nullable = false)
    private String name;

    private String description;

    private UUID ownerUserId;

    private boolean active = true;

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public UUID getOwnerUserId() {
        return ownerUserId;
    }

    public void setOwnerUserId(UUID ownerUserId) {
        this.ownerUserId = ownerUserId;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }
}
