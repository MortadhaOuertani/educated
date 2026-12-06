package tn.tekup.unitek.stages.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.SQLRestriction;
import tn.tekup.unitek.shared.domain.TenantEntity;

/**
 * A session of internship requests: the students of one niveau (yearNumber 1 to 5, read from their study level,
 * ING-2-… is 2) declare one kind of internship between opensOn and closesOn.
 */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "internship_campaign", schema = "stages")
public class InternshipCampaign extends TenantEntity {

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private UUID academicYearId;

    @Column(nullable = false)
    private int yearNumber;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "nature_id", nullable = false)
    private InternshipNature nature;

    @Column(nullable = false)
    private LocalDate opensOn;

    @Column(nullable = false)
    private LocalDate closesOn;

    /** Students may declare today. */
    public boolean isOpenOn(LocalDate day) {
        return !day.isBefore(opensOn) && !day.isAfter(closesOn);
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public UUID getAcademicYearId() {
        return academicYearId;
    }

    public void setAcademicYearId(UUID academicYearId) {
        this.academicYearId = academicYearId;
    }

    public int getYearNumber() {
        return yearNumber;
    }

    public void setYearNumber(int yearNumber) {
        this.yearNumber = yearNumber;
    }

    public InternshipNature getNature() {
        return nature;
    }

    public void setNature(InternshipNature nature) {
        this.nature = nature;
    }

    public LocalDate getOpensOn() {
        return opensOn;
    }

    public void setOpensOn(LocalDate opensOn) {
        this.opensOn = opensOn;
    }

    public LocalDate getClosesOn() {
        return closesOn;
    }

    public void setClosesOn(LocalDate closesOn) {
        this.closesOn = closesOn;
    }
}
