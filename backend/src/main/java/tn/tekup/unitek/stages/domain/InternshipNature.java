package tn.tekup.unitek.stages.domain;

import org.hibernate.annotations.SQLRestriction;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;
import tn.tekup.unitek.shared.domain.LocalizedText;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** Kind of internship (1st year, 2nd year, PFE). */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "internship_nature", schema = "stages")
public class InternshipNature extends TenantEntity {

    @Column(nullable = false, length = 40)
    private String code;

    @Embedded
    private LocalizedText label;

    private UUID studyLevelId;

    private boolean requiresDefense;

    private Integer minWeeks;

    /** The student uploads a report (rapport de stage). */
    private boolean requiresReport;

    /** The student uploads the internship certificate (attestation de stage). */
    private boolean requiresCertificate = true;

    public InternshipNature() {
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

    public UUID getStudyLevelId() {
        return studyLevelId;
    }

    public void setStudyLevelId(UUID studyLevelId) {
        this.studyLevelId = studyLevelId;
    }

    public boolean isRequiresDefense() {
        return requiresDefense;
    }

    public void setRequiresDefense(boolean requiresDefense) {
        this.requiresDefense = requiresDefense;
    }

    public Integer getMinWeeks() {
        return minWeeks;
    }

    public void setMinWeeks(Integer minWeeks) {
        this.minWeeks = minWeeks;
    }


    public boolean isRequiresReport() {
        return requiresReport;
    }

    public void setRequiresReport(boolean requiresReport) {
        this.requiresReport = requiresReport;
    }

    public boolean isRequiresCertificate() {
        return requiresCertificate;
    }

    public void setRequiresCertificate(boolean requiresCertificate) {
        this.requiresCertificate = requiresCertificate;
    }
}
