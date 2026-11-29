package tn.tekup.unitek.vieetablissement.domain;

import tn.tekup.unitek.shared.domain.Activable;
import org.hibernate.annotations.SQLRestriction;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;
import tn.tekup.unitek.shared.domain.TenantEntity;

@Entity
@SQLRestriction("archived_at is null")
@Table(name = "access_point", schema = "vieetablissement")
public class AccessPoint extends TenantEntity implements Activable {

    private UUID siteId;

    @Column(nullable = false, length = 40)
    private String code;

    @Column(nullable = false)
    private String name;

    private boolean active = true;

    public AccessPoint() {
    }

    public UUID getSiteId() {
        return siteId;
    }

    public void setSiteId(UUID siteId) {
        this.siteId = siteId;
    }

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

    @Override
    public boolean isActive() {
        return active;
    }

    @Override
    public void setActive(boolean active) {
        this.active = active;
    }
}
