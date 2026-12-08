package tn.tekup.unitek.pedagogie.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import tn.tekup.unitek.pedagogie.api.AssignmentTeacherChanged;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.parametrage.api.SchoolClassInfo;
import tn.tekup.unitek.pedagogie.domain.EmploymentType;
import tn.tekup.unitek.pedagogie.domain.StudyPlanSubject;
import tn.tekup.unitek.pedagogie.domain.StudyPlanSubjectRepository;
import tn.tekup.unitek.pedagogie.domain.Teacher;
import tn.tekup.unitek.pedagogie.domain.TeacherGradeRepository;
import tn.tekup.unitek.pedagogie.domain.TeacherRepository;
import tn.tekup.unitek.pedagogie.domain.TeachingAssignment;
import tn.tekup.unitek.pedagogie.domain.TeachingAssignmentRepository;
import tn.tekup.unitek.shared.domain.Money;
import tn.tekup.unitek.shared.domain.PersonInfo;
import tn.tekup.unitek.shared.domain.SessionType;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/** Teachers and teaching assignments (who teaches which subject to which class). */
@Service
@Transactional
public class TeachingService {

    /**
     * A teacher's details. {@code permanentSince} is the Monday a vacataire's permanent contract starts: when he turns
     * permanent without it, his contract starts this week.
     */
    public record TeacherData(PersonInfo person, String employeeNumber, String gradeCode,
            EmploymentType employmentType, LocalDate hireDate, Money hourlyRate, Integer statutoryHours,
            Integer maxWeeklyHours, LocalDate permanentSince) {

        public TeacherData(PersonInfo person, String employeeNumber, String gradeCode, EmploymentType employmentType,
                LocalDate hireDate, Money hourlyRate, Integer statutoryHours, Integer maxWeeklyHours) {
            this(person, employeeNumber, gradeCode, employmentType, hireDate, hourlyRate, statutoryHours,
                    maxWeeklyHours, null);
        }
    }

    /** A teacher's evening rate, supervision pay, students to supervise and hours per semester (null = the grade's). */
    public record TeacherTerms(BigDecimal eveningHourlyRate, BigDecimal supervisionRate, Integer studentsToSupervise,
            Integer semesterHours) {

        public static final TeacherTerms FROM_GRADE = new TeacherTerms(null, null, null, null);
    }

    public Teacher createTeacher(TeacherData data) {
        return createTeacher(data, TeacherTerms.FROM_GRADE);
    }

    public record Workload(UUID teacherId, UUID academicYearId, Integer statutoryHours, int assignedHours,
            boolean overloaded) {
    }

    private final TeacherRepository teachers;
    private final TeacherGradeRepository grades;
    private final TeachingAssignmentRepository assignments;
    private final StudyPlanSubjectRepository studyPlanSubjects;
    private final ParametrageDirectory parametrage;

    private final ApplicationEventPublisher events;

    public TeachingService(TeacherRepository teachers, TeacherGradeRepository grades,
            TeachingAssignmentRepository assignments, StudyPlanSubjectRepository studyPlanSubjects,
            ParametrageDirectory parametrage, ApplicationEventPublisher events) {
        this.events = events;
        this.teachers = teachers;
        this.grades = grades;
        this.assignments = assignments;
        this.studyPlanSubjects = studyPlanSubjects;
        this.parametrage = parametrage;
    }

    @Transactional(readOnly = true)
    public List<Teacher> teachers() {
        return teachers.findAllByOrderByPersonLastNameAscPersonFirstNameAsc();
    }

    @Transactional(readOnly = true)
    public Teacher teacher(UUID id) {
        return teachers.findById(id).orElseThrow(() -> new NotFoundException("Teacher", id));
    }

    public Teacher createTeacher(TeacherData data, TeacherTerms terms) {
        Teacher teacher = apply(new Teacher(), data, terms);
        teacher.setActive(true);
        return teachers.save(teacher);
    }

    /** The teacher's department (none: null); it must exist. */
    public Teacher setDepartment(Teacher teacher, UUID departmentId) {
        if (departmentId != null && parametrage.findDepartment(departmentId).isEmpty()) {
            throw new NotFoundException("Department", departmentId);
        }
        teacher.setDepartmentId(departmentId);
        return teacher;
    }

    /** Changes the teacher's details; terms left empty take the (new) grade's. */
    public Teacher updateTeacher(UUID id, TeacherData data, TeacherTerms terms) {
        return apply(teacher(id), data, terms);
    }

    /**
     * A vacataire becoming permanent: his contract starts on a Monday (given, or this week's), and his work before it
     * stays paid as a vacataire's, at the prices of the grade he had then (kept, as his grade may change with the
     * contract). Back to vacataire, or permanent from the start: no date.
     */
    private static void contract(Teacher teacher, TeacherData data) {
        if (data.employmentType() != EmploymentType.PERMANENT) {
            teacher.setPermanentSince(null);
            teacher.setVisitingGrade(null);
            return;
        }
        LocalDate since = data.permanentSince();
        if (since != null && since.getDayOfWeek() != java.time.DayOfWeek.MONDAY) {
            throw new BusinessRuleException("teacher.permanentSinceMonday",
                    "A permanent contract starts on a Monday, the first day of a week.");
        }
        boolean wasVisiting = teacher.getEmploymentType() == EmploymentType.VISITING;
        if (wasVisiting) {
            teacher.setVisitingGrade(teacher.getGrade());
        }
        if (since != null) {
            teacher.setPermanentSince(since);
        } else if (wasVisiting) {
            teacher.setPermanentSince(LocalDate.now().with(
                    java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY)));
        }
    }

    private Teacher apply(Teacher teacher, TeacherData data, TeacherTerms terms) {
        if (data.employeeNumber() != null && teachers.findByEmployeeNumber(data.employeeNumber())
                .filter(other -> !other.getId().equals(teacher.getId())).isPresent()) {
            throw new BusinessRuleException("teacher.employeeNumber",
                    "Employee number " + data.employeeNumber() + " is already used.");
        }
        teacher.setPerson(data.person());
        teacher.setEmployeeNumber(data.employeeNumber());
        var grade = grades.findByCode(data.gradeCode())
                .orElseThrow(() -> new NotFoundException("TeacherGrade", data.gradeCode()));
        contract(teacher, data);
        teacher.setGrade(grade);
        teacher.setEmploymentType(data.employmentType());
        teacher.setHireDate(data.hireDate());
        // Without a rate of its own, the teacher takes the grade's.
        teacher.setHourlyRate(data.hourlyRate() != null && data.hourlyRate().amount() != null ? data.hourlyRate()
                : grade.getHourlyRate() == null ? null : new Money(grade.getHourlyRate(), Money.TND));
        teacher.setEveningHourlyRate(terms.eveningHourlyRate() != null ? terms.eveningHourlyRate()
                : grade.getEveningHourlyRate());
        teacher.setSupervisionRate(terms.supervisionRate() != null ? terms.supervisionRate() : grade.getSupervisionRate());
        teacher.setStudentsToSupervise(terms.studentsToSupervise() != null ? terms.studentsToSupervise()
                : grade.getStudentsToSupervise());
        teacher.setSemesterHours(terms.semesterHours() != null ? terms.semesterHours() : grade.getSemesterHours());
        teacher.setStatutoryHours(data.statutoryHours());
        teacher.setMaxWeeklyHours(data.maxWeeklyHours());
        return teacher;
    }

    @Transactional(readOnly = true)
    public TeachingAssignment assignment(UUID id) {
        return assignments.findById(id).orElseThrow(() -> new NotFoundException("TeachingAssignment", id));
    }

    @Transactional(readOnly = true)
    public List<TeachingAssignment> assignmentsOfClass(UUID schoolClassId) {
        return assignments.findAllBySchoolClassId(schoolClassId);
    }

    @Transactional(readOnly = true)
    public List<TeachingAssignment> assignmentsOfYear(UUID academicYearId) {
        return assignments.findAllByAcademicYearId(academicYearId);
    }

    @Transactional(readOnly = true)
    public List<TeachingAssignment> assignmentsOfTeacher(UUID teacherId) {
        return assignments.findAllByTeacher_Id(teacherId);
    }

    /** The subject must belong to a study plan of the class's level, and each session type is assigned once. */
    public TeachingAssignment createAssignment(UUID studyPlanSubjectId, UUID schoolClassId, SessionType sessionType,
            Integer plannedHours, UUID teacherId) {
        StudyPlanSubject planSubject = studyPlanSubjects.findById(studyPlanSubjectId)
                .orElseThrow(() -> new NotFoundException("StudyPlanSubject", studyPlanSubjectId));
        SchoolClassInfo schoolClass = parametrage.findSchoolClass(schoolClassId)
                .orElseThrow(() -> new NotFoundException("SchoolClass", schoolClassId));
        UUID planLevel = planSubject.getTeachingUnit().getStudyPlan().getStudyLevelId();
        if (!Objects.equals(planLevel, schoolClass.studyLevelId())) {
            throw new BusinessRuleException("assignment.level",
                    "This subject is not in a study plan of the class's level.");
        }
        UUID planYear = planSubject.getTeachingUnit().getStudyPlan().getAcademicYearId();
        if (planYear != null && !planYear.equals(schoolClass.academicYearId())) {
            throw new BusinessRuleException("assignment.year",
                    "This subject is in the study plan of another academic year.");
        }
        if (assignments.existsByStudyPlanSubject_IdAndSchoolClassIdAndSessionType(studyPlanSubjectId, schoolClassId,
                sessionType)) {
            throw new BusinessRuleException("assignment.duplicate",
                    "This subject is already assigned to the class for " + sessionType + ".");
        }
        TeachingAssignment assignment = new TeachingAssignment();
        assignment.setStudyPlanSubject(planSubject);
        assignment.setSchoolClassId(schoolClassId);
        assignment.setAcademicYearId(schoolClass.academicYearId());
        assignment.setSessionType(sessionType);
        assignment.setPlannedHours(plannedHours);
        assignment.setTeacher(teacherId == null ? null : teacher(teacherId));
        return assignments.save(assignment);
    }

    public TeachingAssignment changeTeacher(UUID assignmentId, UUID teacherId) {
        TeachingAssignment assignment = assignment(assignmentId);
        assignment.setTeacher(teacherId == null ? null : teacher(teacherId));
        return assignment;
    }

    /**
     * Gives an assignment to a teacher between two dates (null = the semester) for a group (null = the whole class).
     * With `allSessions`, its scheduled sessions follow: all of them, else those between the dates.
     */
    public TeachingAssignment assignTeacher(UUID assignmentId, UUID teacherId, LocalDate from, LocalDate to,
            String groupCode, boolean allSessions) {
        if (from != null && to != null && to.isBefore(from)) {
            throw new BusinessRuleException("assignment.dates", "The end date is before the start date.");
        }
        TeachingAssignment assignment = changeTeacher(assignmentId, teacherId);
        assignment.setTeacherFrom(from);
        assignment.setTeacherTo(to);
        assignment.setGroupCode(groupCode == null || groupCode.isBlank() ? null : groupCode.trim());
        if (allSessions || from != null || to != null) {
            events.publishEvent(new AssignmentTeacherChanged(assignment.getEstablishmentId(), assignment.getId(),
                    teacherId, allSessions ? null : from, allSessions ? null : to));
        }
        return assignment;
    }

    /** Fiche de charge: planned hours of the teacher's assignments in a year, compared to the statutory hours. */
    @Transactional(readOnly = true)
    public Workload workload(UUID teacherId, UUID academicYearId) {
        Teacher teacher = teacher(teacherId);
        int assigned = assignments.findAllByTeacher_IdAndAcademicYearId(teacherId, academicYearId).stream()
                .mapToInt(a -> a.getPlannedHours() == null ? 0 : a.getPlannedHours())
                .sum();
        Integer statutory = teacher.getStatutoryHours();
        return new Workload(teacherId, academicYearId, statutory, assigned, statutory != null && assigned > statutory);
    }

    /** The assignment, if this teacher teaches it. Used by the teacher portal so teachers only see their classes. */
    @Transactional(readOnly = true)
    public TeachingAssignment assignmentOfTeacher(UUID assignmentId, UUID teacherId) {
        TeachingAssignment assignment = assignment(assignmentId);
        if (assignment.getTeacher() == null || !assignment.getTeacher().getId().equals(teacherId)) {
            throw new NotFoundException("TeachingAssignment", assignmentId);
        }
        return assignment;
    }
}
