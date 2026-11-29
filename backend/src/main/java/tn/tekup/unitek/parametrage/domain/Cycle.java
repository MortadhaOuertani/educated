package tn.tekup.unitek.parametrage.domain;

import tn.tekup.unitek.shared.domain.Activable;
import org.hibernate.annotations.SQLRestriction;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import tn.tekup.unitek.shared.domain.LocalizedText;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** Cycle préparatoire, cycle d'ingénieur, licence, master... */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "cycle", schema = "parametrage")
public class Cycle extends TenantEntity implements Activable {

    @Column(nullable = false, length = 20)
    private String code;

    @Embedded
    private LocalizedText name;

    private Integer durationYears;

    private boolean active = true;

    public Cycle() {
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public LocalizedText getName() {
        return name;
    }

    public void setName(LocalizedText name) {
        this.name = name;
    }

    public Integer getDurationYears() {
        return durationYears;
    }

    public void setDurationYears(Integer durationYears) {
        this.durationYears = durationYears;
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
