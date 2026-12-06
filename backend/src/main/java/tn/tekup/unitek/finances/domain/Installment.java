package tn.tekup.unitek.finances.domain;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import tn.tekup.unitek.shared.domain.Money;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** Échéance. */
@Entity
@Table(name = "installment", schema = "finances")
public class Installment extends TenantEntity {

    @Column(nullable = false)
    private Integer installmentNumber;

    /** Null for a deferred installment (due some months after the diploma). */
    private LocalDate dueDate;

    @Embedded
    private Money amount;

    @Embedded
    private Money paidAmount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private InstallmentStatus status;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "fee_plan_id", nullable = false)
    private StudentFeePlan feePlan;

    @OneToMany(mappedBy = "installment", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<PaymentReminder> reminders = new ArrayList<>();

    private boolean deferred;

    private Integer monthsAfterGraduation;

    /** What the installment is for: « Frais d'inscription » or the tranche's name. */
    @Column(length = 120)
    private String label;

    public Installment() {
    }

    public Integer getInstallmentNumber() {
        return installmentNumber;
    }

    public void setInstallmentNumber(Integer installmentNumber) {
        this.installmentNumber = installmentNumber;
    }

    public LocalDate getDueDate() {
        return dueDate;
    }

    public void setDueDate(LocalDate dueDate) {
        this.dueDate = dueDate;
    }

    public Money getAmount() {
        return amount;
    }

    public void setAmount(Money amount) {
        this.amount = amount;
    }

    public Money getPaidAmount() {
        return paidAmount;
    }

    public void setPaidAmount(Money paidAmount) {
        this.paidAmount = paidAmount;
    }

    public InstallmentStatus getStatus() {
        return status;
    }

    public void setStatus(InstallmentStatus status) {
        this.status = status;
    }

    public StudentFeePlan getFeePlan() {
        return feePlan;
    }

    public void setFeePlan(StudentFeePlan feePlan) {
        this.feePlan = feePlan;
    }

    public List<PaymentReminder> getReminders() {
        return reminders;
    }

    public boolean isDeferred() {
        return deferred;
    }

    public void setDeferred(boolean deferred) {
        this.deferred = deferred;
    }

    public Integer getMonthsAfterGraduation() {
        return monthsAfterGraduation;
    }

    public void setMonthsAfterGraduation(Integer monthsAfterGraduation) {
        this.monthsAfterGraduation = monthsAfterGraduation;
    }

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }
}
