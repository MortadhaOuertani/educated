package tn.tekup.unitek.finances.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import tn.tekup.unitek.shared.domain.TenantEntity;

/**
 * One installment of a payment mode: a percentage of the fees, due on a day of the academic year (month and day),
 * or, when {@code afterGraduation}, some months after the diploma.
 */
@Entity
@Table(name = "payment_mode_step", schema = "finances")
public class PaymentModeStep extends TenantEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "payment_mode_id")
    private PaymentMode paymentMode;

    /** The tranche this step applies to (its dates); the due fields below are copied from it. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "period_id")
    private PaymentPeriod period;

    @Column(nullable = false)
    private int position;

    @Column(nullable = false, precision = 5, scale = 2)
    private BigDecimal percent;

    private Integer dueMonth;

    private Integer dueDay;

    private boolean afterGraduation;

    private Integer monthsAfterGraduation;

    public PaymentModeStep() {
    }

    public PaymentMode getPaymentMode() {
        return paymentMode;
    }

    public void setPaymentMode(PaymentMode paymentMode) {
        this.paymentMode = paymentMode;
    }

    public int getPosition() {
        return position;
    }

    public void setPosition(int position) {
        this.position = position;
    }

    public BigDecimal getPercent() {
        return percent;
    }

    public void setPercent(BigDecimal percent) {
        this.percent = percent;
    }

    public Integer getDueMonth() {
        return dueMonth;
    }

    public void setDueMonth(Integer dueMonth) {
        this.dueMonth = dueMonth;
    }

    public Integer getDueDay() {
        return dueDay;
    }

    public void setDueDay(Integer dueDay) {
        this.dueDay = dueDay;
    }

    public boolean isAfterGraduation() {
        return afterGraduation;
    }

    public void setAfterGraduation(boolean afterGraduation) {
        this.afterGraduation = afterGraduation;
    }

    public Integer getMonthsAfterGraduation() {
        return monthsAfterGraduation;
    }

    public void setMonthsAfterGraduation(Integer monthsAfterGraduation) {
        this.monthsAfterGraduation = monthsAfterGraduation;
    }

    public PaymentPeriod getPeriod() {
        return period;
    }

    public void setPeriod(PaymentPeriod period) {
        this.period = period;
    }
}
