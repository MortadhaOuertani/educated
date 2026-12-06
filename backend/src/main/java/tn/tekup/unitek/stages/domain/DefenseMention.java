package tn.tekup.unitek.stages.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import org.hibernate.annotations.SQLRestriction;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** A mention a defense can get (Excellent, Très bien…), with the grade from which it is suggested. */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "defense_mention", schema = "stages")
public class DefenseMention extends TenantEntity {

    @Column(nullable = false, length = 80)
    private String label;

    @Column(precision = 5, scale = 2)
    private BigDecimal minGrade;

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }

    public BigDecimal getMinGrade() {
        return minGrade;
    }

    public void setMinGrade(BigDecimal minGrade) {
        this.minGrade = minGrade;
    }
}
