package tn.tekup.unitek.pedagogie.web;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import tn.tekup.unitek.pedagogie.domain.CourseJournalEntry;
import tn.tekup.unitek.pedagogie.domain.CourseMaterial;
import tn.tekup.unitek.pedagogie.domain.EmploymentType;
import tn.tekup.unitek.pedagogie.domain.Homework;
import tn.tekup.unitek.pedagogie.domain.MakeUpRequest;
import tn.tekup.unitek.pedagogie.domain.MakeUpStatus;
import tn.tekup.unitek.pedagogie.domain.StudyPlan;
import tn.tekup.unitek.pedagogie.domain.StudyPlanStatus;
import tn.tekup.unitek.pedagogie.domain.StudyPlanSubject;
import tn.tekup.unitek.pedagogie.domain.Subject;
import tn.tekup.unitek.pedagogie.domain.SubjectAssessment;
import tn.tekup.unitek.pedagogie.domain.Teacher;
import tn.tekup.unitek.pedagogie.domain.TeacherGrade;
import tn.tekup.unitek.pedagogie.domain.TeachingAssignment;
import tn.tekup.unitek.pedagogie.domain.TeachingUnit;
import tn.tekup.unitek.shared.domain.AssessmentType;
import tn.tekup.unitek.shared.domain.LocalizedText;
import tn.tekup.unitek.shared.domain.Money;
import tn.tekup.unitek.shared.domain.PersonInfo;
import tn.tekup.unitek.shared.domain.SessionType;

/** Request and response bodies of the pedagogie REST API. */
final class PedagogieDtos {

    private PedagogieDtos() {
    }

    /** {@code hourlyRate} is the day rate. */
    record TeacherGradeDto(UUID id, Long recordNumber, String code, LocalizedText label, BigDecimal hourlyRate,
            BigDecimal eveningHourlyRate, BigDecimal supervisionRate, Integer studentsToSupervise,
            Integer semesterHours, boolean active, BigDecimal invigilationRate, BigDecimal eveningInvigilationRate,
            BigDecimal juryRate, BigDecimal reporterRate) {
        static TeacherGradeDto from(TeacherGrade g) {
            return new TeacherGradeDto(g.getId(), g.getRecordNumber(), g.getCode(), g.getLabel(), g.getHourlyRate(),
                    g.getEveningHourlyRate(), g.getSupervisionRate(), g.getStudentsToSupervise(),
                    g.getSemesterHours(), g.isActive(), g.getInvigilationRate(), g.getEveningInvigilationRate(),
                    g.getJuryRate(), g.getReporterRate());
        }
    }

    record TeacherGradeRequest(@NotBlank @Size(max = 20) String code, @NotNull LocalizedText label,
            @PositiveOrZero BigDecimal hourlyRate, @PositiveOrZero BigDecimal eveningHourlyRate,
            @PositiveOrZero BigDecimal supervisionRate, @PositiveOrZero Integer studentsToSupervise,
            @PositiveOrZero Integer semesterHours, @PositiveOrZero BigDecimal invigilationRate,
            @PositiveOrZero BigDecimal eveningInvigilationRate, @PositiveOrZero BigDecimal juryRate,
            @PositiveOrZero BigDecimal reporterRate) {
    }

    record SubjectDto(UUID id, Long recordNumber, String code, LocalizedText name, String description, UUID teachingDomainId,
            BigDecimal defaultCoefficient, Integer defaultCredits, boolean active, String reportLabel, String nature,
            Integer defaultHours) {
        static SubjectDto from(Subject s) {
            return new SubjectDto(s.getId(), s.getRecordNumber(), s.getCode(), s.getName(), s.getDescription(), s.getTeachingDomainId(),
                    s.getDefaultCoefficient(), s.getDefaultCredits(), s.isActive(), s.getReportLabel(), s.getNature(),
                    s.getDefaultHours());
        }
    }

    record SubjectRequest(@NotBlank @Size(max = 40) String code, @NotNull LocalizedText name, String description,
            UUID teachingDomainId, BigDecimal defaultCoefficient, Integer defaultCredits,
            @Size(max = 255) String reportLabel, @Size(max = 40) String nature, @Min(0) Integer defaultHours,
            Boolean active) {
    }

    record AssessmentDto(AssessmentType assessmentType, BigDecimal weightPercent, BigDecimal maxScore) {
        static AssessmentDto from(SubjectAssessment a) {
            return new AssessmentDto(a.getAssessmentType(), a.getWeightPercent(), a.getMaxScore());
        }
    }

    record PlanSubjectDto(UUID id, Long recordNumber, UUID subjectId, String subjectCode, LocalizedText subjectName,
            BigDecimal coefficient, Integer credits, Integer lectureHours, Integer tutorialHours, Integer labHours,
            Integer projectHours, List<AssessmentDto> assessments, BigDecimal eliminatoryMark, boolean deferred,
            Integer deferredSemester, boolean optional, Integer reportOrder, String reportLabel, String optionalGroup,
            boolean noGrade, boolean internship, Integer maxStudents, boolean excludedBeforeInternship,
            boolean ignoreIfNoGrade, boolean hiddenInReport, String rhythm) {
        static PlanSubjectDto from(StudyPlanSubject s) {
            return new PlanSubjectDto(s.getId(), s.getRecordNumber(), s.getSubject().getId(), s.getSubject().getCode(),
                    s.getSubject().getName(), s.getCoefficient(), s.getCredits(), s.getLectureHours(),
                    s.getTutorialHours(), s.getLabHours(), s.getProjectHours(),
                    s.getAssessments().stream().map(AssessmentDto::from).toList(), s.getEliminatoryMark(),
                    s.isDeferred(), s.getDeferredSemester(), s.isOptional(), s.getReportOrder(), s.getReportLabel(),
                    s.getOptionalGroup(), s.isNoGrade(), s.isInternship(), s.getMaxStudents(),
                    s.isExcludedBeforeInternship(), s.isIgnoreIfNoGrade(), s.isHiddenInReport(), s.getRhythm());
        }
    }

    record UnitDto(UUID id, Long recordNumber, String code, LocalizedText name, BigDecimal coefficient, Integer credits,
            List<PlanSubjectDto> subjects) {
        static UnitDto from(TeachingUnit u) {
            return new UnitDto(u.getId(), u.getRecordNumber(), u.getCode(), u.getName(), u.getCoefficient(), u.getCredits(),
                    u.getSubjects().stream().map(PlanSubjectDto::from).toList());
        }
    }

    record StudyPlanDto(UUID id, Long recordNumber, String code, String description, UUID studyLevelId, Integer semesterNumber,
            UUID academicYearId, StudyPlanStatus status, List<UnitDto> units) {
        static StudyPlanDto from(StudyPlan p) {
            return new StudyPlanDto(p.getId(), p.getRecordNumber(), p.getCode(), p.getDescription(), p.getStudyLevelId(),
                    p.getSemesterNumber(), p.getAcademicYearId(), p.getStatus(),
                    p.getUnits().stream().map(UnitDto::from).toList());
        }
    }

    record AssessmentRequest(@NotNull AssessmentType assessmentType, @NotNull BigDecimal weightPercent,
            BigDecimal maxScore) {
    }

    record PlanSubjectRequest(@NotNull UUID subjectId, BigDecimal coefficient, Integer credits, Integer lectureHours,
            Integer tutorialHours, Integer labHours, Integer projectHours, List<@Valid AssessmentRequest> assessments) {
    }

    record UnitRequest(@NotBlank String code, @NotNull LocalizedText name, BigDecimal coefficient, Integer credits,
            @NotEmpty List<@Valid PlanSubjectRequest> subjects) {
    }

    /** academicYearId: the year the plan is taught in (the current year when left out). */
    record StudyPlanRequest(@NotBlank @Size(max = 80) String code, String description, @NotNull UUID studyLevelId,
            @NotNull Integer semesterNumber, UUID academicYearId, @NotEmpty List<@Valid UnitRequest> units) {
    }

    /** Copies the study plans of one academic year into another. */
    record CopyPlansRequest(@NotNull UUID fromYearId, @NotNull UUID toYearId) {
    }

    /** A teaching unit without its subjects (they are added one by one). */
    record UnitEditRequest(@NotBlank @Size(max = 40) String code, @NotBlank String name, BigDecimal coefficient,
            @Min(0) Integer credits) {
    }

    /** A new unit, put in the study plan of its level and semester (made if missing). */
    record NewUnitRequest(@NotNull UUID studyLevelId, @NotNull @Min(1) @Max(12) Integer semesterNumber,
            UUID academicYearId, @Valid @NotNull UnitEditRequest unit) {
    }

    /** A subject of a unit with its rules; the subject itself cannot change once in the unit. */
    record UnitSubjectRequest(@NotNull UUID subjectId, BigDecimal coefficient, Integer credits,
            @Min(0) Integer lectureHours, @Min(0) Integer tutorialHours, @Min(0) Integer labHours,
            @Min(0) Integer projectHours, List<@Valid AssessmentRequest> assessments, BigDecimal eliminatoryMark,
            boolean deferred, Integer deferredSemester, boolean optional, @Min(1) Integer reportOrder,
            @Size(max = 255) String reportLabel, @Size(max = 80) String optionalGroup, boolean noGrade,
            boolean internship, @Min(0) Integer maxStudents, boolean excludedBeforeInternship,
            boolean ignoreIfNoGrade, boolean hiddenInReport,
            @Pattern(regexp = "WEEKLY|FORTNIGHTLY|WEEKLY_THEN_FORTNIGHTLY") String rhythm) {
    }

    /** The hour volume of a subject in a plan; empty means none of that kind. */
    record HoursRequest(@Min(0) @Max(2000) Integer lectureHours, @Min(0) @Max(2000) Integer tutorialHours,
            @Min(0) @Max(2000) Integer labHours, @Min(0) @Max(2000) Integer projectHours) {
    }

    record StudyPlanStatusRequest(@NotNull StudyPlanStatus status) {
    }

    record TeacherDto(UUID id, Long recordNumber, String employeeNumber, PersonInfo person, String gradeCode, LocalizedText grade,
            EmploymentType employmentType, LocalDate hireDate, Money hourlyRate, Integer statutoryHours,
            Integer maxWeeklyHours, boolean active, BigDecimal eveningHourlyRate, BigDecimal supervisionRate,
            Integer studentsToSupervise, Integer semesterHours, LocalDate permanentSince, String visitingGradeCode,
            LocalizedText visitingGrade, UUID departmentId) {
        static TeacherDto from(Teacher t) {
            return new TeacherDto(t.getId(), t.getRecordNumber(), t.getEmployeeNumber(), t.getPerson(), t.getGrade().getCode(),
                    t.getGrade().getLabel(), t.getEmploymentType(), t.getHireDate(), t.getHourlyRate(),
                    t.getStatutoryHours(), t.getMaxWeeklyHours(), t.isActive(), t.getEveningHourlyRate(),
                    t.getSupervisionRate(), t.getStudentsToSupervise(), t.getSemesterHours(), t.getPermanentSince(),
                    t.getVisitingGrade() == null ? null : t.getVisitingGrade().getCode(),
                    t.getVisitingGrade() == null ? null : t.getVisitingGrade().getLabel(), t.getDepartmentId());
        }
    }

    record TeacherRequest(@NotNull PersonInfo person, @Size(max = 40) String employeeNumber,
            @NotBlank String gradeCode, @NotNull EmploymentType employmentType, LocalDate hireDate, Money hourlyRate,
            Integer statutoryHours, Integer maxWeeklyHours, @PositiveOrZero BigDecimal eveningHourlyRate,
            @PositiveOrZero BigDecimal supervisionRate, @PositiveOrZero Integer studentsToSupervise,
            @PositiveOrZero Integer semesterHours, LocalDate permanentSince, UUID departmentId) {
    }

    /** {@code classCode} is filled where the class is looked up (teacher portal, back-office list). */
    record AssignmentDto(UUID id, Long recordNumber, UUID studyPlanSubjectId, UUID subjectId, String subjectCode,
            LocalizedText subjectName, UUID schoolClassId, String classCode, UUID academicYearId,
            SessionType sessionType, Integer plannedHours, UUID teacherId, String teacherName,
            Integer semesterNumber, LocalDate teacherFrom, LocalDate teacherTo, String groupCode, String rhythm) {
        static AssignmentDto from(TeachingAssignment a) {
            return from(a, null);
        }

        static AssignmentDto from(TeachingAssignment a, String classCode) {
            Subject subject = a.getStudyPlanSubject().getSubject();
            Teacher teacher = a.getTeacher();
            return new AssignmentDto(a.getId(), a.getRecordNumber(), a.getStudyPlanSubject().getId(), subject.getId(), subject.getCode(),
                    subject.getName(), a.getSchoolClassId(), classCode, a.getAcademicYearId(), a.getSessionType(),
                    a.getPlannedHours(), teacher == null ? null : teacher.getId(),
                    teacher == null ? null : teacher.getPerson().fullName(), semesterOf(a.getStudyPlanSubject()),
                    a.getTeacherFrom(), a.getTeacherTo(), a.getGroupCode(), a.getStudyPlanSubject().getRhythm());
        }

        /** The semester the subject is taught in: its période report, else its plan's. */
        private static Integer semesterOf(StudyPlanSubject s) {
            return s.getDeferredSemester() != null ? s.getDeferredSemester()
                    : s.getTeachingUnit().getStudyPlan().getSemesterNumber();
        }
    }

    record AssignmentRequest(@NotNull UUID studyPlanSubjectId, @NotNull UUID schoolClassId,
            @NotNull SessionType sessionType, Integer plannedHours, UUID teacherId, LocalDate startDate,
            LocalDate endDate, @Size(max = 20) String groupCode) {
    }

    /** The teacher of an assignment, when (empty = the semester), for which group, and whether its sessions follow. */
    record TeacherChangeRequest(UUID teacherId, LocalDate startDate, LocalDate endDate,
            @Size(max = 20) String groupCode, boolean allSessions) {
    }

    record MaterialDto(UUID id, Long recordNumber, UUID assignmentId, LocalizedText subjectName, String title, String materialType,
            String description, UUID fileId, boolean visibleToStudents, Instant publishedAt, Instant createdAt) {
        static MaterialDto from(CourseMaterial m) {
            return new MaterialDto(m.getId(), m.getRecordNumber(), m.getTeachingAssignment().getId(),
                    m.getTeachingAssignment().getStudyPlanSubject().getSubject().getName(), m.getTitle(),
                    m.getMaterialType().name(), m.getDescription(), m.getFileId(), m.isVisibleToStudents(),
                    m.getPublishedAt(), m.getCreatedAt());
        }
    }

    record JournalDto(UUID id, Long recordNumber, UUID sessionOccurrenceId, String content, Instant confirmedAt) {
        static JournalDto from(CourseJournalEntry e) {
            return new JournalDto(e.getId(), e.getRecordNumber(), e.getSessionOccurrenceId(), e.getContent(), e.getConfirmedAt());
        }
    }

    record JournalRequest(@NotNull UUID sessionOccurrenceId, @NotBlank String content) {
    }

    record HomeworkDto(UUID id, Long recordNumber, UUID assignmentId, LocalizedText subjectName, String title, String description,
            LocalDate assignedDate, LocalDate dueDate) {
        static HomeworkDto from(Homework h) {
            return new HomeworkDto(h.getId(), h.getRecordNumber(), h.getTeachingAssignment().getId(),
                    h.getTeachingAssignment().getStudyPlanSubject().getSubject().getName(), h.getTitle(),
                    h.getDescription(), h.getAssignedDate(), h.getDueDate());
        }
    }

    record HomeworkRequest(@NotBlank String title, String description, @NotNull LocalDate assignedDate,
            LocalDate dueDate, UUID sessionOccurrenceId) {
    }

    record MakeUpDto(UUID id, Long recordNumber, UUID assignmentId, LocalizedText subjectName, UUID schoolClassId, String teacherName,
            UUID originalOccurrenceId, LocalDate requestedDate, LocalTime startTime, LocalTime endTime, UUID roomId,
            String reason, MakeUpStatus status, Instant decidedAt) {
        static MakeUpDto from(MakeUpRequest r) {
            TeachingAssignment a = r.getTeachingAssignment();
            return new MakeUpDto(r.getId(), r.getRecordNumber(), a.getId(), a.getStudyPlanSubject().getSubject().getName(),
                    a.getSchoolClassId(), r.getTeacher() == null ? null : r.getTeacher().getPerson().fullName(),
                    r.getOriginalOccurrenceId(), r.getRequestedDate(), r.getStartTime(), r.getEndTime(),
                    r.getRoomId(), r.getReason(), r.getStatus(), r.getDecidedAt());
        }
    }

    record MakeUpRequestBody(@NotNull UUID teachingAssignmentId, @NotNull UUID originalOccurrenceId,
            @NotNull LocalDate requestedDate, @NotNull LocalTime startTime, @NotNull LocalTime endTime, UUID roomId,
            @Size(max = 1000) String reason) {
    }

    record DecisionRequest(@NotNull MakeUpStatus status) {
    }

    record LinkDto(String url) {
    }
}
