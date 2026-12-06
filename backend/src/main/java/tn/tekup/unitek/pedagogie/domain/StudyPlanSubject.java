package tn.tekup.unitek.pedagogie.domain;

import org.hibernate.annotations.SQLRestriction;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** A subject inside a teaching unit, with coefficient, credits and hours. */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "study_plan_subject", schema = "pedagogie")
public class StudyPlanSubject extends TenantEntity {

    @Column(precision = 6, scale = 2)
    private BigDecimal coefficient;

    private Integer credits;

    /** Below this mark the subject is failed whatever the average. */
    @Column(precision = 5, scale = 2)
    private BigDecimal eliminatoryMark;

    /** Marked as deferred (reporté). */
    private boolean deferred;

    /** The semester the subject is taught in (période report), set whether it is deferred or not. */
    private Integer deferredSemester;

    private boolean optional;

    /** WEEKLY, FORTNIGHTLY or WEEKLY_THEN_FORTNIGHTLY; null = worked out from its hours. */
    @Column(length = 30)
    private String rhythm;

    public String getRhythm() {
        return rhythm;
    }

    public void setRhythm(String rhythm) {
        this.rhythm = rhythm;
    }

    /** Its place on report cards. */
    private Integer reportOrder;

    /** Its label on report cards (empty = the subject's). */
    @Column(length = 255)
    private String reportLabel;

    /** The group of optional subjects it belongs to (one of them is taken). */
    @Column(length = 80)
    private String optionalGroup;

    /** Taught without a grade. */
    private boolean noGrade;

    /** An internship (stage). */
    private boolean internship;

    /** The most students it takes. */
    private Integer maxStudents;

    /** Left out of the average computed before the internship. */
    private boolean excludedBeforeInternship;

    /** Left out of the average when no grade was entered. */
    private boolean ignoreIfNoGrade;

    /** Hidden on report cards and PVs. */
    private boolean hiddenInReport;

    public Integer getReportOrder() {
        return reportOrder;
    }

    public void setReportOrder(Integer reportOrder) {
        this.reportOrder = reportOrder;
    }

    public String getReportLabel() {
        return reportLabel;
    }

    public void setReportLabel(String reportLabel) {
        this.reportLabel = reportLabel;
    }

    public String getOptionalGroup() {
        return optionalGroup;
    }

    public void setOptionalGroup(String optionalGroup) {
        this.optionalGroup = optionalGroup;
    }

    public boolean isNoGrade() {
        return noGrade;
    }

    public void setNoGrade(boolean noGrade) {
        this.noGrade = noGrade;
    }

    public boolean isInternship() {
        return internship;
    }

    public void setInternship(boolean internship) {
        this.internship = internship;
    }

    public Integer getMaxStudents() {
        return maxStudents;
    }

    public void setMaxStudents(Integer maxStudents) {
        this.maxStudents = maxStudents;
    }

    public boolean isExcludedBeforeInternship() {
        return excludedBeforeInternship;
    }

    public void setExcludedBeforeInternship(boolean excludedBeforeInternship) {
        this.excludedBeforeInternship = excludedBeforeInternship;
    }

    public boolean isIgnoreIfNoGrade() {
        return ignoreIfNoGrade;
    }

    public void setIgnoreIfNoGrade(boolean ignoreIfNoGrade) {
        this.ignoreIfNoGrade = ignoreIfNoGrade;
    }

    public boolean isHiddenInReport() {
        return hiddenInReport;
    }

    public void setHiddenInReport(boolean hiddenInReport) {
        this.hiddenInReport = hiddenInReport;
    }

    public BigDecimal getEliminatoryMark() {
        return eliminatoryMark;
    }

    public void setEliminatoryMark(BigDecimal eliminatoryMark) {
        this.eliminatoryMark = eliminatoryMark;
    }

    public boolean isDeferred() {
        return deferred;
    }

    public void setDeferred(boolean deferred) {
        this.deferred = deferred;
    }

    public Integer getDeferredSemester() {
        return deferredSemester;
    }

    public void setDeferredSemester(Integer deferredSemester) {
        this.deferredSemester = deferredSemester;
    }

    public boolean isOptional() {
        return optional;
    }

    public void setOptional(boolean optional) {
        this.optional = optional;
    }

    private Integer lectureHours;

    private Integer tutorialHours;

    private Integer labHours;

    private Integer projectHours;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "teaching_unit_id", nullable = false)
    private TeachingUnit teachingUnit;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "subject_id", nullable = false)
    private Subject subject;

    @OneToMany(mappedBy = "studyPlanSubject", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<SubjectAssessment> assessments = new ArrayList<>();

    public StudyPlanSubject() {
    }

    public BigDecimal getCoefficient() {
        return coefficient;
    }

    public void setCoefficient(BigDecimal coefficient) {
        this.coefficient = coefficient;
    }

    public Integer getCredits() {
        return credits;
    }

    public void setCredits(Integer credits) {
        this.credits = credits;
    }

    public Integer getLectureHours() {
        return lectureHours;
    }

    public void setLectureHours(Integer lectureHours) {
        this.lectureHours = lectureHours;
    }

    public Integer getTutorialHours() {
        return tutorialHours;
    }

    public void setTutorialHours(Integer tutorialHours) {
        this.tutorialHours = tutorialHours;
    }

    public Integer getLabHours() {
        return labHours;
    }

    public void setLabHours(Integer labHours) {
        this.labHours = labHours;
    }

    public Integer getProjectHours() {
        return projectHours;
    }

    public void setProjectHours(Integer projectHours) {
        this.projectHours = projectHours;
    }

    public TeachingUnit getTeachingUnit() {
        return teachingUnit;
    }

    public void setTeachingUnit(TeachingUnit teachingUnit) {
        this.teachingUnit = teachingUnit;
    }

    public Subject getSubject() {
        return subject;
    }

    public void setSubject(Subject subject) {
        this.subject = subject;
    }

    public List<SubjectAssessment> getAssessments() {
        return assessments;
    }

    /** A copy of this subject, with its rules, hours and assessments, for the same subject in another year's unit. */
    public StudyPlanSubject copyInto(TeachingUnit unit) {
        StudyPlanSubject copy = new StudyPlanSubject();
        copy.teachingUnit = unit;
        copy.subject = subject;
        copy.coefficient = coefficient;
        copy.credits = credits;
        copy.eliminatoryMark = eliminatoryMark;
        copy.deferred = deferred;
        copy.deferredSemester = deferredSemester;
        copy.optional = optional;
        copy.rhythm = rhythm;
        copy.reportOrder = reportOrder;
        copy.reportLabel = reportLabel;
        copy.optionalGroup = optionalGroup;
        copy.noGrade = noGrade;
        copy.internship = internship;
        copy.maxStudents = maxStudents;
        copy.excludedBeforeInternship = excludedBeforeInternship;
        copy.ignoreIfNoGrade = ignoreIfNoGrade;
        copy.hiddenInReport = hiddenInReport;
        copy.lectureHours = lectureHours;
        copy.tutorialHours = tutorialHours;
        copy.labHours = labHours;
        copy.projectHours = projectHours;
        for (SubjectAssessment assessment : assessments) {
            SubjectAssessment a = new SubjectAssessment();
            a.setStudyPlanSubject(copy);
            a.setAssessmentType(assessment.getAssessmentType());
            a.setWeightPercent(assessment.getWeightPercent());
            a.setMaxScore(assessment.getMaxScore());
            copy.assessments.add(a);
        }
        return copy;
    }
}
