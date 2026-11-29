package tn.tekup.unitek.parametrage.domain;

import tn.tekup.unitek.shared.domain.Activable;
import org.hibernate.annotations.SQLRestriction;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.UUID;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** A class of one study level in one academic year, e.g. ING-5-S-GLSI-B. */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "school_class", schema = "parametrage")
public class SchoolClass extends TenantEntity implements Activable {

    @Column(nullable = false, length = 40)
    private String code;

    private String name;

    private Integer capacity;

    private boolean active;

    /** The teacher in charge of the class (enseignant principal), a pedagogie Teacher id. */
    private UUID headTeacherId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "default_room_id")
    private Room defaultRoom;

    /** The class's identifier in another system. */
    @Column(length = 80)
    private String externalId;

    public UUID getHeadTeacherId() {
        return headTeacherId;
    }

    public void setHeadTeacherId(UUID headTeacherId) {
        this.headTeacherId = headTeacherId;
    }

    public Room getDefaultRoom() {
        return defaultRoom;
    }

    public void setDefaultRoom(Room defaultRoom) {
        this.defaultRoom = defaultRoom;
    }

    public String getExternalId() {
        return externalId;
    }

    public void setExternalId(String externalId) {
        this.externalId = externalId;
    }

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "study_level_id", nullable = false)
    private StudyLevel studyLevel;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "academic_year_id", nullable = false)
    private AcademicYear academicYear;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "site_id")
    private Site site;

    public SchoolClass() {
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public Integer getCapacity() {
        return capacity;
    }

    public void setCapacity(Integer capacity) {
        this.capacity = capacity;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public StudyLevel getStudyLevel() {
        return studyLevel;
    }

    public void setStudyLevel(StudyLevel studyLevel) {
        this.studyLevel = studyLevel;
    }

    public AcademicYear getAcademicYear() {
        return academicYear;
    }

    public void setAcademicYear(AcademicYear academicYear) {
        this.academicYear = academicYear;
    }

    public Site getSite() {
        return site;
    }

    public void setSite(Site site) {
        this.site = site;
    }

}
