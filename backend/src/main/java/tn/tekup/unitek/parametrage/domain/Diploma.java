package tn.tekup.unitek.parametrage.domain;

import tn.tekup.unitek.shared.domain.Activable;
import org.hibernate.annotations.SQLRestriction;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** A diploma a filière leads to, e.g. ING, Diplôme National d'Ingénieur en Informatique. */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "diploma", schema = "parametrage")
public class Diploma extends TenantEntity implements Activable {

    @Column(nullable = false, length = 20)
    private String code;

    @Column(nullable = false)
    private String name;

    private boolean active = true;

    public Diploma() {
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
