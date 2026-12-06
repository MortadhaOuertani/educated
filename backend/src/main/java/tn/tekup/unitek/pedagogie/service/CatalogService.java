package tn.tekup.unitek.pedagogie.service;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.pedagogie.domain.StudyPlan;
import tn.tekup.unitek.pedagogie.domain.StudyPlanRepository;
import tn.tekup.unitek.pedagogie.domain.StudyPlanStatus;
import tn.tekup.unitek.pedagogie.domain.StudyPlanSubject;
import tn.tekup.unitek.pedagogie.domain.Subject;
import tn.tekup.unitek.pedagogie.domain.SubjectAssessment;
import tn.tekup.unitek.pedagogie.domain.SubjectRepository;
import tn.tekup.unitek.pedagogie.domain.TeacherGrade;
import tn.tekup.unitek.pedagogie.domain.TeacherGradeRepository;
import tn.tekup.unitek.pedagogie.domain.TeachingUnit;
import tn.tekup.unitek.pedagogie.domain.TeachingUnitRepository;
import tn.tekup.unitek.pedagogie.domain.StudyPlanSubjectRepository;
import tn.tekup.unitek.shared.domain.AssessmentType;
import tn.tekup.unitek.shared.domain.LocalizedText;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/** Teacher grades, subjects and study plans (plans d'étude). */
@Service
@Transactional
public class CatalogService {

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    public record SubjectData(String code, LocalizedText name, String description, UUID teachingDomainId,
            BigDecimal defaultCoefficient, Integer defaultCredits) {
    }

    public record AssessmentData(AssessmentType assessmentType, BigDecimal weightPercent, BigDecimal maxScore) {
    }

    public record PlanSubjectData(UUID subjectId, BigDecimal coefficient, Integer credits, Integer lectureHours,
            Integer tutorialHours, Integer labHours, Integer projectHours, List<AssessmentData> assessments) {
    }

    public record UnitData(String code, LocalizedText name, BigDecimal coefficient, Integer credits,
            List<PlanSubjectData> subjects) {
    }

    /** A new study plan; academicYearId null means the establishment's current year. */
    public record StudyPlanData(String code, String description, UUID studyLevelId, int semesterNumber,
            UUID academicYearId, List<UnitData> units) {
    }

    /** What a copy of plans did: plans made in the target year, and level/semester pairs it already had. */
    public record CopyResult(int copied, int skipped) {
    }

    /** The rules of a subject inside its unit, and how it shows on report cards and counts in averages. */
    public record SubjectRules(BigDecimal eliminatoryMark, boolean deferred, Integer deferredSemester,
            boolean optional, Integer reportOrder, String reportLabel, String optionalGroup, boolean noGrade,
            boolean internship, Integer maxStudents, boolean excludedBeforeInternship, boolean ignoreIfNoGrade,
            boolean hiddenInReport, String rhythm) {
    }

    /** A subject's label on report cards, its nature and usual hours. */
    public record SubjectDetails(String reportLabel, String nature, Integer defaultHours) {
    }

    private final TeacherGradeRepository grades;
    private final SubjectRepository subjects;
    private final StudyPlanRepository studyPlans;
    private final ParametrageDirectory parametrage;
    private final TeachingUnitRepository units;
    private final StudyPlanSubjectRepository planSubjects;

    public CatalogService(TeacherGradeRepository grades, SubjectRepository subjects, StudyPlanRepository studyPlans,
            ParametrageDirectory parametrage, TeachingUnitRepository units, StudyPlanSubjectRepository planSubjects) {
        this.grades = grades;
        this.subjects = subjects;
        this.studyPlans = studyPlans;
        this.parametrage = parametrage;
        this.units = units;
        this.planSubjects = planSubjects;
    }

    @Transactional(readOnly = true)
    public List<TeacherGrade> grades() {
        return grades.findAllByOrderByCode();
    }

    /**
     * What a grade sets for its teachers: day and evening rates, supervision pay, students and hours, and the
     * prices used for the monthly fees (invigilation by day and evening, PFE jury and rapporteur).
     */
    public record GradeTerms(BigDecimal hourlyRate, BigDecimal eveningHourlyRate, BigDecimal supervisionRate,
            Integer studentsToSupervise, Integer semesterHours, BigDecimal invigilationRate,
            BigDecimal eveningInvigilationRate, BigDecimal juryRate, BigDecimal reporterRate) {
    }

    public TeacherGrade createGrade(String code, LocalizedText label) {
        return createGrade(code, label, new GradeTerms(null, null, null, null, null, null, null, null, null));
    }

    public TeacherGrade createGrade(String code, LocalizedText label, GradeTerms terms) {
        if (grades.findByCode(code).isPresent()) {
            throw new BusinessRuleException("teacherGrade.code", "Grade " + code + " already exists.");
        }
        TeacherGrade grade = new TeacherGrade();
        grade.setCode(code);
        grade.setLabel(label);
        return grades.save(applyTerms(grade, terms));
    }

    /** Changes a grade; its new rate is for the teachers created from now on (the others keep theirs). */
    public TeacherGrade updateGrade(UUID id, String code, LocalizedText label, GradeTerms terms) {
        TeacherGrade grade = grades.findById(id).orElseThrow(() -> new NotFoundException("TeacherGrade", id));
        if (grades.findByCode(code).filter(other -> !other.getId().equals(id)).isPresent()) {
            throw new BusinessRuleException("teacherGrade.code", "Grade " + code + " already exists.");
        }
        grade.setCode(code);
        grade.setLabel(label);
        return applyTerms(grade, terms);
    }

    private static TeacherGrade applyTerms(TeacherGrade grade, GradeTerms terms) {
        grade.setHourlyRate(terms.hourlyRate());
        grade.setEveningHourlyRate(terms.eveningHourlyRate());
        grade.setSupervisionRate(terms.supervisionRate());
        grade.setStudentsToSupervise(terms.studentsToSupervise());
        grade.setSemesterHours(terms.semesterHours());
        grade.setInvigilationRate(terms.invigilationRate());
        grade.setEveningInvigilationRate(terms.eveningInvigilationRate());
        grade.setJuryRate(terms.juryRate());
        grade.setReporterRate(terms.reporterRate());
        return grade;
    }

    @Transactional(readOnly = true)
    public List<Subject> subjects() {
        return subjects.findAllByOrderByCode();
    }

    @Transactional(readOnly = true)
    public Subject subject(UUID id) {
        return subjects.findById(id).orElseThrow(() -> new NotFoundException("Subject", id));
    }

    public Subject createSubject(SubjectData data) {
        if (subjects.findByCode(data.code()).isPresent()) {
            throw new BusinessRuleException("subject.code", "Subject " + data.code() + " already exists.");
        }
        Subject subject = new Subject();
        subject.setCode(data.code());
        subject.setName(data.name());
        subject.setDescription(data.description());
        subject.setTeachingDomainId(data.teachingDomainId());
        subject.setDefaultCoefficient(data.defaultCoefficient());
        subject.setDefaultCredits(data.defaultCredits());
        subject.setActive(true);
        return subjects.save(subject);
    }

    /** Changes a subject: code (still unique), names, coefficient, credits, report label, nature and hours. */
    public Subject updateSubject(UUID id, SubjectData data, SubjectDetails details, boolean active) {
        Subject subject = subject(id);
        if (subjects.findByCode(data.code()).filter(other -> !other.getId().equals(id)).isPresent()) {
            throw new BusinessRuleException("subject.code", "Subject " + data.code() + " already exists.");
        }
        subject.setCode(data.code());
        subject.setName(data.name());
        subject.setDescription(data.description());
        subject.setTeachingDomainId(data.teachingDomainId());
        subject.setDefaultCoefficient(data.defaultCoefficient());
        subject.setDefaultCredits(data.defaultCredits());
        subject.setActive(active);
        return setDetails(subject, details);
    }

    public Subject setDetails(Subject subject, SubjectDetails details) {
        subject.setReportLabel(blankToNull(details.reportLabel()));
        subject.setNature(blankToNull(details.nature()));
        subject.setDefaultHours(details.defaultHours());
        return subject;
    }

    private static String blankToNull(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }

    @Transactional(readOnly = true)
    public List<StudyPlan> studyPlans() {
        return studyPlans.findAllByOrderByCode();
    }

    @Transactional(readOnly = true)
    public StudyPlan studyPlan(UUID id) {
        return studyPlans.findById(id).orElseThrow(() -> new NotFoundException("StudyPlan", id));
    }

    /** Creates a draft plan with its teaching units, subjects and grade weights (which must add up to 100 %). */
    public StudyPlan createStudyPlan(StudyPlanData data) {
        if (studyPlans.findByCode(data.code()).isPresent()) {
            throw new BusinessRuleException("studyPlan.code", "Study plan " + data.code() + " already exists.");
        }
        if (!parametrage.studyLevelExists(data.studyLevelId())) {
            throw new NotFoundException("StudyLevel", data.studyLevelId());
        }
        UUID yearId = yearOrCurrent(data.academicYearId());
        if (studyPlans.existsByStudyLevelIdAndSemesterNumberAndAcademicYearId(data.studyLevelId(),
                data.semesterNumber(), yearId)) {
            throw new BusinessRuleException("studyPlan.exists",
                    "This level already has a study plan for this semester in this academic year.");
        }
        StudyPlan plan = new StudyPlan();
        plan.setAcademicYearId(yearId);
        plan.setCode(data.code());
        plan.setDescription(data.description());
        plan.setStudyLevelId(data.studyLevelId());
        plan.setSemesterNumber(data.semesterNumber());
        plan.setStatus(StudyPlanStatus.DRAFT);
        int order = 1;
        for (UnitData unitData : data.units()) {
            TeachingUnit unit = new TeachingUnit();
            unit.setStudyPlan(plan);
            unit.setCode(unitData.code());
            unit.setName(unitData.name());
            unit.setCoefficient(unitData.coefficient());
            unit.setCredits(unitData.credits());
            unit.setOrderIndex(order++);
            for (PlanSubjectData subjectData : unitData.subjects()) {
                unit.getSubjects().add(planSubject(unit, subjectData));
            }
            plan.getUnits().add(unit);
        }
        return studyPlans.save(plan);
    }

    /**
     * Adds an empty unit to the study plan of a level and a semester in an academic year (null: the current one),
     * making that plan (a draft named after the level and the year, "ING-1-S1-2026") when there is none yet.
     */
    public StudyPlan addUnit(UUID studyLevelId, int semesterNumber, UUID academicYearId, UnitData unitData) {
        UUID yearId = yearOrCurrent(academicYearId);
        StudyPlan plan = studyPlans.findFirstByStudyLevelIdAndSemesterNumberAndAcademicYearIdOrderByCode(studyLevelId,
                semesterNumber, yearId).orElseGet(() -> newPlan(studyLevelId, semesterNumber, yearId));
        return addUnit(plan.getId(), unitData);
    }

    /**
     * Copies the study plans of one academic year into another (a new year starts from the programme of the year
     * before, then only what changes is edited). A level and semester that already has a plan in the target year is
     * left as it is. The copies are drafts.
     */
    public CopyResult copyPlans(UUID fromYearId, UUID toYearId) {
        if (fromYearId.equals(toYearId)) {
            throw new BusinessRuleException("studyPlan.copySameYear", "Choose another year to copy from.");
        }
        yearOrCurrent(fromYearId);
        yearOrCurrent(toYearId);
        int copied = 0;
        int skipped = 0;
        for (StudyPlan source : studyPlans.findAllByAcademicYearId(fromYearId)) {
            if (studyPlans.existsByStudyLevelIdAndSemesterNumberAndAcademicYearId(source.getStudyLevelId(),
                    source.getSemesterNumber(), toYearId)) {
                skipped++;
                continue;
            }
            StudyPlan plan = newPlan(source.getStudyLevelId(), source.getSemesterNumber(), toYearId);
            plan.setDescription(source.getDescription());
            for (TeachingUnit sourceUnit : source.getUnits()) {
                TeachingUnit unit = new TeachingUnit();
                unit.setStudyPlan(plan);
                unit.setCode(sourceUnit.getCode());
                unit.setName(sourceUnit.getName());
                unit.setCoefficient(sourceUnit.getCoefficient());
                unit.setCredits(sourceUnit.getCredits());
                unit.setOrderIndex(sourceUnit.getOrderIndex());
                sourceUnit.getSubjects().forEach(subject -> unit.getSubjects().add(subject.copyInto(unit)));
                plan.getUnits().add(unit);
            }
            copied++;
        }
        return new CopyResult(copied, skipped);
    }

    /** The given academic year, checked, or the establishment's current year. */
    private UUID yearOrCurrent(UUID academicYearId) {
        if (academicYearId == null) {
            return parametrage.currentAcademicYear().map(y -> y.id()).orElseThrow(() -> new BusinessRuleException(
                    "studyPlan.noYear", "Create the academic year first."));
        }
        parametrage.findAcademicYear(academicYearId)
                .orElseThrow(() -> new NotFoundException("AcademicYear", academicYearId));
        return academicYearId;
    }

    private StudyPlan newPlan(UUID studyLevelId, int semesterNumber, UUID academicYearId) {
        String levelCode = parametrage.studyLevelCode(studyLevelId)
                .orElseThrow(() -> new NotFoundException("StudyLevel", studyLevelId));
        String yearStart = parametrage.findAcademicYear(academicYearId)
                .map(y -> "-" + y.startDate().getYear()).orElse("");
        String base = levelCode + "-S" + semesterNumber + yearStart;
        String code = base;
        for (int n = 2; studyPlans.findByCode(code).isPresent(); n++) {
            code = base + "-" + n;
        }
        StudyPlan plan = new StudyPlan();
        plan.setAcademicYearId(academicYearId);
        plan.setCode(code);
        plan.setStudyLevelId(studyLevelId);
        plan.setSemesterNumber(semesterNumber);
        plan.setStatus(StudyPlanStatus.DRAFT);
        return studyPlans.save(plan);
    }

    /** Adds a teaching unit (with its subjects) at the end of an existing study plan. */
    public StudyPlan addUnit(UUID planId, UnitData unitData) {
        StudyPlan plan = studyPlan(planId);
        TeachingUnit unit = new TeachingUnit();
        unit.setStudyPlan(plan);
        unit.setCode(unitData.code());
        unit.setName(unitData.name());
        unit.setCoefficient(unitData.coefficient());
        unit.setCredits(unitData.credits());
        unit.setOrderIndex(plan.getUnits().size() + 1);
        for (PlanSubjectData subjectData : unitData.subjects()) {
            unit.getSubjects().add(planSubject(unit, subjectData));
        }
        plan.getUnits().add(unit);
        return studyPlans.save(plan);
    }

    /** Changes the code, name, coefficient and credits of a teaching unit. */
    public StudyPlan updateUnit(UUID unitId, String code, LocalizedText name, BigDecimal coefficient, Integer credits) {
        TeachingUnit unit = units.findById(unitId).orElseThrow(() -> new NotFoundException("TeachingUnit", unitId));
        unit.setCode(code);
        unit.setName(name);
        unit.setCoefficient(coefficient);
        unit.setCredits(credits);
        return unit.getStudyPlan();
    }

    /** Puts a subject in a teaching unit, with its coefficient, hours, grade weights and rules. */
    public StudyPlan addUnitSubject(UUID unitId, PlanSubjectData data, SubjectRules rules) {
        TeachingUnit unit = units.findById(unitId).orElseThrow(() -> new NotFoundException("TeachingUnit", unitId));
        if (unit.getSubjects().stream().anyMatch(s -> s.getSubject().getId().equals(data.subjectId()))) {
            throw new BusinessRuleException("unit.subjectTaken", "This subject is already in the unit.");
        }
        StudyPlanSubject planSubject = planSubject(unit, data);
        applyRules(planSubject, rules);
        // Saved now so the answer carries its id.
        unit.getSubjects().add(planSubjects.save(planSubject));
        return unit.getStudyPlan();
    }

    /** Changes a subject of a unit: coefficient, credits, hours, grade weights and rules (the subject stays). */
    public StudyPlan updateUnitSubject(UUID planSubjectId, PlanSubjectData data, SubjectRules rules) {
        StudyPlanSubject current = planSubjects.findById(planSubjectId)
                .orElseThrow(() -> new NotFoundException("StudyPlanSubject", planSubjectId));
        // Built like a new one (same checks on the weights), then copied on the current row.
        StudyPlanSubject updated = planSubject(current.getTeachingUnit(), data);
        current.setCoefficient(updated.getCoefficient());
        current.setCredits(updated.getCredits());
        current.setLectureHours(updated.getLectureHours());
        current.setTutorialHours(updated.getTutorialHours());
        current.setLabHours(updated.getLabHours());
        current.setProjectHours(updated.getProjectHours());
        current.getAssessments().clear();
        updated.getAssessments().forEach(a -> {
            a.setStudyPlanSubject(current);
            current.getAssessments().add(a);
        });
        applyRules(current, rules);
        return current.getTeachingUnit().getStudyPlan();
    }

    private static void applyRules(StudyPlanSubject planSubject, SubjectRules rules) {
        planSubject.setEliminatoryMark(rules.eliminatoryMark());
        planSubject.setDeferred(rules.deferred());
        planSubject.setDeferredSemester(rules.deferredSemester());
        planSubject.setOptional(rules.optional());
        planSubject.setReportOrder(rules.reportOrder());
        planSubject.setReportLabel(blankToNull(rules.reportLabel()));
        planSubject.setOptionalGroup(blankToNull(rules.optionalGroup()));
        planSubject.setNoGrade(rules.noGrade());
        planSubject.setInternship(rules.internship());
        planSubject.setMaxStudents(rules.maxStudents());
        planSubject.setExcludedBeforeInternship(rules.excludedBeforeInternship());
        planSubject.setIgnoreIfNoGrade(rules.ignoreIfNoGrade());
        planSubject.setHiddenInReport(rules.hiddenInReport());
        planSubject.setRhythm(rules.rhythm() == null || rules.rhythm().isBlank() ? null : rules.rhythm());
    }

    /** Changes the hour volume of a subject of the plan: lecture (cours), tutorial (TD), lab (TP) and project hours. */
    public StudyPlan changeHours(UUID planId, UUID planSubjectId, Integer lectureHours, Integer tutorialHours,
            Integer labHours, Integer projectHours) {
        StudyPlan plan = studyPlan(planId);
        StudyPlanSubject subject = plan.getUnits().stream().flatMap(u -> u.getSubjects().stream())
                .filter(s -> s.getId().equals(planSubjectId)).findFirst()
                .orElseThrow(() -> new NotFoundException("StudyPlanSubject", planSubjectId));
        subject.setLectureHours(lectureHours);
        subject.setTutorialHours(tutorialHours);
        subject.setLabHours(labHours);
        subject.setProjectHours(projectHours);
        return plan;
    }

    public StudyPlan changeStatus(UUID id, StudyPlanStatus status) {
        StudyPlan plan = studyPlan(id);
        plan.setStatus(status);
        return plan;
    }

    private StudyPlanSubject planSubject(TeachingUnit unit, PlanSubjectData data) {
        Subject subject = subject(data.subjectId());
        StudyPlanSubject planSubject = new StudyPlanSubject();
        planSubject.setTeachingUnit(unit);
        planSubject.setSubject(subject);
        planSubject.setCoefficient(data.coefficient() != null ? data.coefficient() : subject.getDefaultCoefficient());
        planSubject.setCredits(data.credits() != null ? data.credits() : subject.getDefaultCredits());
        planSubject.setLectureHours(data.lectureHours());
        planSubject.setTutorialHours(data.tutorialHours());
        planSubject.setLabHours(data.labHours());
        planSubject.setProjectHours(data.projectHours());
        List<AssessmentData> assessments = data.assessments() == null ? List.of() : data.assessments();
        BigDecimal total = BigDecimal.ZERO;
        for (AssessmentData assessmentData : assessments) {
            SubjectAssessment assessment = new SubjectAssessment();
            assessment.setStudyPlanSubject(planSubject);
            assessment.setAssessmentType(assessmentData.assessmentType());
            assessment.setWeightPercent(assessmentData.weightPercent());
            assessment.setMaxScore(assessmentData.maxScore() != null ? assessmentData.maxScore() : BigDecimal.valueOf(20));
            planSubject.getAssessments().add(assessment);
            total = total.add(assessmentData.weightPercent());
        }
        if (!assessments.isEmpty() && total.compareTo(HUNDRED) != 0) {
            throw new BusinessRuleException("studyPlan.weights",
                    "The grade weights of " + subject.getCode() + " add up to " + total + " %, not 100 %.");
        }
        return planSubject;
    }
}
