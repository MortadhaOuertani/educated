package tn.tekup.unitek.emploidutemps.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.LocalDate;
import org.hibernate.annotations.SQLRestriction;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** Days of the university calendar without classes (public holiday, vacation): no session is created on them. */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "calendar_closure", schema = "emploidutemps")
public class CalendarClosure extends TenantEntity {

    @Column(nullable = false)
    private String label;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private ClosureType closureType;

    @Column(nullable = false)
    private LocalDate startDate;

    @Column(nullable = false)
    private LocalDate endDate;

    public CalendarClosure() {
    }

    public boolean covers(LocalDate date) {
        return !date.isBefore(startDate) && !date.isAfter(endDate);
    }

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }

    public ClosureType getClosureType() {
        return closureType;
    }

    public void setClosureType(ClosureType closureType) {
        this.closureType = closureType;
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public void setStartDate(LocalDate startDate) {
        this.startDate = startDate;
    }

    public LocalDate getEndDate() {
        return endDate;
    }

    public void setEndDate(LocalDate endDate) {
        this.endDate = endDate;
    }
}
