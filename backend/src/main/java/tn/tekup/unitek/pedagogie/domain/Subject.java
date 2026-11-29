package tn.tekup.unitek.pedagogie.domain;

import tn.tekup.unitek.shared.domain.Activable;
import org.hibernate.annotations.SQLRestriction;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.UUID;
import tn.tekup.unitek.shared.domain.LocalizedText;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** A subject (matière). */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "subject", schema = "pedagogie")
public class Subject extends TenantEntity implements Activable {

    @Column(nullable = false, length = 40)
    private String code;

    @Embedded
    private LocalizedText name;

    @Column(length = 1000)
    private String description;

    private UUID teachingDomainId;

    @Column(precision = 6, scale = 2)
    private BigDecimal defaultCoefficient;

    private Integer defaultCredits;

    private boolean active;

    /** The label on report cards (empty = its name). */
    @Column(length = 255)
    private String reportLabel;

    /** Fondamentale, transversale, optionnelle, pratique. */
    @Column(length = 40)
    private String nature;

    /** Its usual hour volume. */
    private Integer defaultHours;

    public String getReportLabel() {
        return reportLabel;
    }

    public void setReportLabel(String reportLabel) {
        this.reportLabel = reportLabel;
    }

    public String getNature() {
        return nature;
    }

    public void setNature(String nature) {
        this.nature = nature;
    }

    public Integer getDefaultHours() {
        return defaultHours;
    }

    public void setDefaultHours(Integer defaultHours) {
        this.defaultHours = defaultHours;
    }

    public Subject() {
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

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public UUID getTeachingDomainId() {
        return teachingDomainId;
    }

    public void setTeachingDomainId(UUID teachingDomainId) {
        this.teachingDomainId = teachingDomainId;
    }

    public BigDecimal getDefaultCoefficient() {
        return defaultCoefficient;
    }

    public void setDefaultCoefficient(BigDecimal defaultCoefficient) {
        this.defaultCoefficient = defaultCoefficient;
    }

    public Integer getDefaultCredits() {
        return defaultCredits;
    }

    public void setDefaultCredits(Integer defaultCredits) {
        this.defaultCredits = defaultCredits;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

}
