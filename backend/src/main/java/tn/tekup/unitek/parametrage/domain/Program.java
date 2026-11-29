package tn.tekup.unitek.parametrage.domain;

import tn.tekup.unitek.shared.domain.Activable;
import org.hibernate.annotations.SQLRestriction;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import tn.tekup.unitek.shared.domain.LocalizedText;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** A filière, e.g. Informatique. */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "program", schema = "parametrage")
public class Program extends TenantEntity implements Activable {

    @Column(nullable = false, length = 20)
    private String code;

    @Embedded
    private LocalizedText name;

    private String diplomaTitle;

    private boolean active;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "diploma_id")
    private Diploma diploma;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "department_id")
    private Department department;

    public Program() {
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

    public String getDiplomaTitle() {
        return diplomaTitle;
    }

    public void setDiplomaTitle(String diplomaTitle) {
        this.diplomaTitle = diplomaTitle;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public Diploma getDiploma() {
        return diploma;
    }

    /** Sets the diploma and keeps its title on the filière, so it stays readable if the diploma is deleted. */
    public void setDiploma(Diploma diploma) {
        this.diploma = diploma;
        this.diplomaTitle = diploma == null ? null : diploma.getName();
    }

    public Department getDepartment() {
        return department;
    }

    public void setDepartment(Department department) {
        this.department = department;
    }

}
