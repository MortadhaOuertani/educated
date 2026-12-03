package tn.tekup.unitek.scolarite.domain;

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
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.SQLRestriction;
import tn.tekup.unitek.shared.domain.PersonInfo;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** Demande de préinscription. */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "pre_registration_request", schema = "scolarite")
public class PreRegistrationRequest extends TenantEntity {

    @Embedded
    private PersonInfo applicant;

    @Column(nullable = false)
    private UUID programId;

    @Column(nullable = false)
    private UUID studyLevelId;

    @Column(nullable = false)
    private UUID academicYearId;

    @Column(length = 100)
    private String baccalaureateSection;

    @Column(precision = 5, scale = 2)
    private BigDecimal baccalaureateAverage;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private PreRegistrationStatus status;

    private UUID reviewedByUserId;

    private Instant reviewedAt;

    @Column(length = 1000)
    private String decisionNote;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "converted_to_id")
    private Student convertedTo;

    @Column(length = 20)
    private String studyRhythm;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private MaritalStatus maritalStatus;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private IdDocumentType idDocumentType;

    @Column(length = 50)
    private String idDocumentNumber;

    @Column(length = 100)
    private String baccalaureateCountry;

    private Integer baccalaureateYear;

    @Column(length = 100)
    private String lastStudyCountry;

    @Column(length = 255)
    private String lastStudyInstitution;

    @Column(length = 255)
    private String lastStudyDiploma;

    @Column(length = 255)
    private String lastStudySpecialty;

    @Column(length = 100)
    private String lastStudyLevel;

    private Integer lastStudyYear;

    private Instant consentAt;

    private UUID paymentModeId;

    private UUID enrollmentId;

    @OneToMany(mappedBy = "request", cascade = CascadeType.ALL, orphanRemoval = true)
    @org.hibernate.annotations.BatchSize(size = 100)
    private List<PreRegistrationDocument> documents = new ArrayList<>();

    public PreRegistrationRequest() {
    }

    public PersonInfo getApplicant() {
        return applicant;
    }

    public void setApplicant(PersonInfo applicant) {
        this.applicant = applicant;
    }

    public UUID getProgramId() {
        return programId;
    }

    public void setProgramId(UUID programId) {
        this.programId = programId;
    }

    public UUID getStudyLevelId() {
        return studyLevelId;
    }

    public void setStudyLevelId(UUID studyLevelId) {
        this.studyLevelId = studyLevelId;
    }

    public UUID getAcademicYearId() {
        return academicYearId;
    }

    public void setAcademicYearId(UUID academicYearId) {
        this.academicYearId = academicYearId;
    }

    public String getBaccalaureateSection() {
        return baccalaureateSection;
    }

    public void setBaccalaureateSection(String baccalaureateSection) {
        this.baccalaureateSection = baccalaureateSection;
    }

    public BigDecimal getBaccalaureateAverage() {
        return baccalaureateAverage;
    }

    public void setBaccalaureateAverage(BigDecimal baccalaureateAverage) {
        this.baccalaureateAverage = baccalaureateAverage;
    }

    public PreRegistrationStatus getStatus() {
        return status;
    }

    public void setStatus(PreRegistrationStatus status) {
        this.status = status;
    }

    public UUID getReviewedByUserId() {
        return reviewedByUserId;
    }

    public void setReviewedByUserId(UUID reviewedByUserId) {
        this.reviewedByUserId = reviewedByUserId;
    }

    public Instant getReviewedAt() {
        return reviewedAt;
    }

    public void setReviewedAt(Instant reviewedAt) {
        this.reviewedAt = reviewedAt;
    }

    public String getDecisionNote() {
        return decisionNote;
    }

    public void setDecisionNote(String decisionNote) {
        this.decisionNote = decisionNote;
    }

    public Student getConvertedTo() {
        return convertedTo;
    }

    public void setConvertedTo(Student convertedTo) {
        this.convertedTo = convertedTo;
    }

    public List<PreRegistrationDocument> getDocuments() {
        return documents;
    }

    public String getStudyRhythm() {
        return studyRhythm;
    }

    public void setStudyRhythm(String studyRhythm) {
        this.studyRhythm = studyRhythm;
    }

    public MaritalStatus getMaritalStatus() {
        return maritalStatus;
    }

    public void setMaritalStatus(MaritalStatus maritalStatus) {
        this.maritalStatus = maritalStatus;
    }

    public IdDocumentType getIdDocumentType() {
        return idDocumentType;
    }

    public void setIdDocumentType(IdDocumentType idDocumentType) {
        this.idDocumentType = idDocumentType;
    }

    public String getIdDocumentNumber() {
        return idDocumentNumber;
    }

    public void setIdDocumentNumber(String idDocumentNumber) {
        this.idDocumentNumber = idDocumentNumber;
    }

    public String getBaccalaureateCountry() {
        return baccalaureateCountry;
    }

    public void setBaccalaureateCountry(String baccalaureateCountry) {
        this.baccalaureateCountry = baccalaureateCountry;
    }

    public Integer getBaccalaureateYear() {
        return baccalaureateYear;
    }

    public void setBaccalaureateYear(Integer baccalaureateYear) {
        this.baccalaureateYear = baccalaureateYear;
    }

    public String getLastStudyCountry() {
        return lastStudyCountry;
    }

    public void setLastStudyCountry(String lastStudyCountry) {
        this.lastStudyCountry = lastStudyCountry;
    }

    public String getLastStudyInstitution() {
        return lastStudyInstitution;
    }

    public void setLastStudyInstitution(String lastStudyInstitution) {
        this.lastStudyInstitution = lastStudyInstitution;
    }

    public String getLastStudyDiploma() {
        return lastStudyDiploma;
    }

    public void setLastStudyDiploma(String lastStudyDiploma) {
        this.lastStudyDiploma = lastStudyDiploma;
    }

    public String getLastStudySpecialty() {
        return lastStudySpecialty;
    }

    public void setLastStudySpecialty(String lastStudySpecialty) {
        this.lastStudySpecialty = lastStudySpecialty;
    }

    public String getLastStudyLevel() {
        return lastStudyLevel;
    }

    public void setLastStudyLevel(String lastStudyLevel) {
        this.lastStudyLevel = lastStudyLevel;
    }

    public Integer getLastStudyYear() {
        return lastStudyYear;
    }

    public void setLastStudyYear(Integer lastStudyYear) {
        this.lastStudyYear = lastStudyYear;
    }

    public Instant getConsentAt() {
        return consentAt;
    }

    public void setConsentAt(Instant consentAt) {
        this.consentAt = consentAt;
    }

    public UUID getPaymentModeId() {
        return paymentModeId;
    }

    public void setPaymentModeId(UUID paymentModeId) {
        this.paymentModeId = paymentModeId;
    }

    public UUID getEnrollmentId() {
        return enrollmentId;
    }

    public void setEnrollmentId(UUID enrollmentId) {
        this.enrollmentId = enrollmentId;
    }
}
