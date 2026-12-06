package tn.tekup.unitek.finances.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import org.hibernate.annotations.SQLRestriction;
import tn.tekup.unitek.shared.domain.TenantEntity;

/**
 * A tranche the payment modes reuse: a period of the academic year (start and end day, due at its end), or, when
 * {@code afterStudies}, a period counted in months after the diploma (due at its last month).
 */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "payment_period", schema = "finances")
public class PaymentPeriod extends TenantEntity {

    @Column(nullable = false, length = 120)
    private String label;

    private boolean afterStudies;

    private Integer startMonth;

    private Integer startDay;

    private Integer endMonth;

    private Integer endDay;

    private Integer startMonthsAfter;

    private Integer endMonthsAfter;

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }

    public boolean isAfterStudies() {
        return afterStudies;
    }

    public void setAfterStudies(boolean afterStudies) {
        this.afterStudies = afterStudies;
    }

    public Integer getStartMonth() {
        return startMonth;
    }

    public void setStartMonth(Integer startMonth) {
        this.startMonth = startMonth;
    }

    public Integer getStartDay() {
        return startDay;
    }

    public void setStartDay(Integer startDay) {
        this.startDay = startDay;
    }

    public Integer getEndMonth() {
        return endMonth;
    }

    public void setEndMonth(Integer endMonth) {
        this.endMonth = endMonth;
    }

    public Integer getEndDay() {
        return endDay;
    }

    public void setEndDay(Integer endDay) {
        this.endDay = endDay;
    }

    public Integer getStartMonthsAfter() {
        return startMonthsAfter;
    }

    public void setStartMonthsAfter(Integer startMonthsAfter) {
        this.startMonthsAfter = startMonthsAfter;
    }

    public Integer getEndMonthsAfter() {
        return endMonthsAfter;
    }

    public void setEndMonthsAfter(Integer endMonthsAfter) {
        this.endMonthsAfter = endMonthsAfter;
    }
}
