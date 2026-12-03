package tn.tekup.unitek.finances.domain;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.List;
import org.hibernate.annotations.SQLRestriction;
import tn.tekup.unitek.shared.domain.Activable;
import tn.tekup.unitek.shared.domain.TenantEntity;

/**
 * Mode de paiement (M1, M2, M3...): how a student's fees are split into installments, each a share of the total due
 * on a day of the academic year, or some months after the diploma.
 */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "payment_mode", schema = "finances")
public class PaymentMode extends TenantEntity implements Activable {

    @Column(nullable = false, length = 20)
    private String code;

    @Column(nullable = false, length = 200)
    private String label;

    @Column(length = 1000)
    private String description;

    private boolean active;

    @OneToMany(mappedBy = "paymentMode", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("position")
    private List<PaymentModeStep> steps = new ArrayList<>();

    public PaymentMode() {
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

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

    @Override
    public boolean isActive() {
        return active;
    }

    @Override
    public void setActive(boolean active) {
        this.active = active;
    }

    public List<PaymentModeStep> getSteps() {
        return steps;
    }
}
