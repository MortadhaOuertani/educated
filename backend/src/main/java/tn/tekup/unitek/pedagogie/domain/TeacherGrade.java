package tn.tekup.unitek.pedagogie.domain;

import tn.tekup.unitek.shared.domain.Activable;
import org.hibernate.annotations.SQLRestriction;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import tn.tekup.unitek.shared.domain.LocalizedText;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** Grade of a teacher (Maître assistant, Ingénieur principal...). */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "teacher_grade", schema = "pedagogie")
public class TeacherGrade extends TenantEntity implements Activable {

    @Column(nullable = false, length = 20)
    private String code;

    @Embedded
    private LocalizedText label;

    /** Its hourly rate in TND, given to the teachers created with it. */
    @Column(precision = 14, scale = 3)
    private BigDecimal hourlyRate;

    /** Hourly rate for evening classes, TND. */
    @Column(precision = 14, scale = 3)
    private BigDecimal eveningHourlyRate;

    /** Pay for supervising one student (encadrement), TND. */
    @Column(precision = 14, scale = 3)
    private BigDecimal supervisionRate;

    /** How many students to supervise (an engineer: 12). */
    private Integer studentsToSupervise;

    /** Teaching hours due per semester (an engineer: 294). */
    private Integer semesterHours;

    /** Pay for one hour of exam invigilation during the day, TND. */
    @Column(precision = 14, scale = 3)
    private BigDecimal invigilationRate;

    /** Pay for one hour of exam invigilation in the evening, TND. */
    @Column(precision = 14, scale = 3)
    private BigDecimal eveningInvigilationRate;

    /** Pay for sitting on a PFE jury, as president or member, per defense, TND. */
    @Column(precision = 14, scale = 3)
    private BigDecimal juryRate;

    /** Pay for being the rapporteur of a PFE defense, per defense, TND. */
    @Column(precision = 14, scale = 3)
    private BigDecimal reporterRate;

    public BigDecimal getInvigilationRate() {
        return invigilationRate;
    }

    public void setInvigilationRate(BigDecimal invigilationRate) {
        this.invigilationRate = invigilationRate;
    }

    public BigDecimal getEveningInvigilationRate() {
        return eveningInvigilationRate;
    }

    public void setEveningInvigilationRate(BigDecimal eveningInvigilationRate) {
        this.eveningInvigilationRate = eveningInvigilationRate;
    }

    public BigDecimal getJuryRate() {
        return juryRate;
    }

    public void setJuryRate(BigDecimal juryRate) {
        this.juryRate = juryRate;
    }

    public BigDecimal getReporterRate() {
        return reporterRate;
    }

    public void setReporterRate(BigDecimal reporterRate) {
        this.reporterRate = reporterRate;
    }

    public BigDecimal getEveningHourlyRate() {
        return eveningHourlyRate;
    }

    public void setEveningHourlyRate(BigDecimal eveningHourlyRate) {
        this.eveningHourlyRate = eveningHourlyRate;
    }

    public BigDecimal getSupervisionRate() {
        return supervisionRate;
    }

    public void setSupervisionRate(BigDecimal supervisionRate) {
        this.supervisionRate = supervisionRate;
    }

    public Integer getStudentsToSupervise() {
        return studentsToSupervise;
    }

    public void setStudentsToSupervise(Integer studentsToSupervise) {
        this.studentsToSupervise = studentsToSupervise;
    }

    public Integer getSemesterHours() {
        return semesterHours;
    }

    public void setSemesterHours(Integer semesterHours) {
        this.semesterHours = semesterHours;
    }

    public BigDecimal getHourlyRate() {
        return hourlyRate;
    }

    public void setHourlyRate(BigDecimal hourlyRate) {
        this.hourlyRate = hourlyRate;
    }

    private boolean active = true;

    public TeacherGrade() {
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public LocalizedText getLabel() {
        return label;
    }

    public void setLabel(LocalizedText label) {
        this.label = label;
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
