package tn.tekup.unitek.pedagogie.api;

import tn.tekup.unitek.pedagogie.domain.MakeUpRequestRepository;
import tn.tekup.unitek.pedagogie.domain.MakeUpRequest;
import java.util.stream.Collectors;
import java.util.Set;
import java.util.Collection;
import java.math.BigDecimal;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.pedagogie.domain.StudyPlanSubject;
import tn.tekup.unitek.pedagogie.domain.StudyPlanSubjectRepository;
import tn.tekup.unitek.pedagogie.domain.SubjectAssessment;
import tn.tekup.unitek.pedagogie.domain.Teacher;
import tn.tekup.unitek.pedagogie.domain.TeacherRepository;
import tn.tekup.unitek.pedagogie.domain.TeachingAssignment;
import tn.tekup.unitek.pedagogie.domain.TeachingAssignmentRepository;
import tn.tekup.unitek.shared.domain.AssessmentType;

/** Read-only lookups other modules use (who teaches what, coefficients, teacher names and rates). */
@Service
@Transactional(readOnly = true)
public class TeachingDirectory {

    private final TeacherRepository teachers;
    private final TeachingAssignmentRepository assignments;
    private final StudyPlanSubjectRepository studyPlanSubjects;
    private final MakeUpRequestRepository makeUps;
    private final tn.tekup.unitek.pedagogie.domain.CourseJournalEntryRepository journal;
    private final tn.tekup.unitek.pedagogie.domain.HomeworkRepository homework;

    TeachingDirectory(TeacherRepository teachers, TeachingAssignmentRepository assignments,
            StudyPlanSubjectRepository studyPlanSubjects, MakeUpRequestRepository makeUps,
            tn.tekup.unitek.pedagogie.domain.CourseJournalEntryRepository journal,
            tn.tekup.unitek.pedagogie.domain.HomeworkRepository homework) {
        this.journal = journal;
        this.homework = homework;
        this.teachers = teachers;
        this.assignments = assignments;
        this.studyPlanSubjects = studyPlanSubjects;
        this.makeUps = makeUps;
    }

    /** The teachers still working, by name. */
    public List<TeacherInfo> activeTeachers() {
        return teachers.findAllByOrderByPersonLastNameAscPersonFirstNameAsc().stream().map(TeachingDirectory::toInfo)
                .filter(TeacherInfo::active).toList();
    }

    /** The department of each active teacher who has one (teacher id to department id). */
    public Map<UUID, UUID> departmentsOfTeachers() {
        Map<UUID, UUID> departments = new java.util.LinkedHashMap<>();
        teachers.findAll().stream().filter(t -> t.isActive() && t.getDepartmentId() != null)
                .forEach(t -> departments.put(t.getId(), t.getDepartmentId()));
        return departments;
    }

    public Optional<TeacherInfo> findTeacher(UUID id) {
        return teachers.findById(id).map(TeachingDirectory::toInfo);
    }

    public Optional<TeacherInfo> findTeacherByEmployeeNumber(String employeeNumber) {
        return teachers.findByEmployeeNumber(employeeNumber).map(TeachingDirectory::toInfo);
    }

    public Optional<TeachingAssignmentInfo> findAssignment(UUID id) {
        return assignments.findById(id).map(TeachingDirectory::toInfo);
    }

    public List<TeachingAssignmentInfo> assignmentsOfClass(UUID schoolClassId) {
        return assignments.findAllBySchoolClassId(schoolClassId).stream().map(TeachingDirectory::toInfo).toList();
    }

    public List<TeachingAssignmentInfo> assignmentsOfTeacher(UUID teacherId) {
        return assignments.findAllByTeacher_Id(teacherId).stream().map(TeachingDirectory::toInfo).toList();
    }

    public Optional<StudyPlanSubjectInfo> findStudyPlanSubject(UUID id) {
        return studyPlanSubjects.findById(id).map(TeachingDirectory::toInfo);
    }

    /** Which of these sessions a teacher asked to make up. */
    /**
     * Sessions deleted with their timetable (super admin): their course journal, homework and make-up requests go
     * too. Runs inside the caller's transaction.
     */
    public void forgetSessions(Collection<UUID> sessionIds) {
        if (sessionIds.isEmpty()) {
            return;
        }
        journal.deleteAllBySessionOccurrenceIdIn(sessionIds);
        homework.deleteAllBySessionOccurrenceIdIn(sessionIds);
        makeUps.deleteAll(makeUps.findAllByOriginalOccurrenceIdIn(sessionIds));
        makeUps.deleteAll(makeUps.findAllByMakeUpOccurrenceIdIn(sessionIds));
    }

    public Set<UUID> sessionsWithMakeUp(Collection<UUID> sessionIds) {
        return makeUps.findAllByOriginalOccurrenceIdIn(sessionIds).stream().map(MakeUpRequest::getOriginalOccurrenceId)
                .collect(Collectors.toSet());
    }

    /** The pay terms of every active teacher (the monthly fees are generated from them). */
    public List<TeacherPayTerms> payTermsOfActiveTeachers() {
        return teachers.findAll().stream().filter(Teacher::isActive).map(TeachingDirectory::toPayTerms).toList();
    }

    public Optional<TeacherPayTerms> payTermsOf(UUID teacherId) {
        return teachers.findById(teacherId).map(TeachingDirectory::toPayTerms);
    }

    private static TeacherPayTerms toPayTerms(Teacher t) {
        var g = t.getGrade();
        return new TeacherPayTerms(t.getId(), t.getPerson().fullName(), t.getEmployeeNumber(),
                t.getEmploymentType() == tn.tekup.unitek.pedagogie.domain.EmploymentType.PERMANENT, g.getLabel().fr(),
                g.getHourlyRate(), g.getEveningHourlyRate(), g.getInvigilationRate(), g.getEveningInvigilationRate(),
                g.getSupervisionRate(), g.getStudentsToSupervise(), g.getJuryRate(), g.getReporterRate(),
                g.getSemesterHours(), t.getEmploymentType() == tn.tekup.unitek.pedagogie.domain.EmploymentType.PERMANENT
                        ? t.getPermanentSince() : null, visitingRates(t));
    }

    /** The prices of the grade a vacataire turned permanent had before his contract. */
    private static TeacherPayTerms.Rates visitingRates(Teacher t) {
        var v = t.getVisitingGrade();
        if (v == null || t.getPermanentSince() == null) {
            return null;
        }
        return new TeacherPayTerms.Rates(v.getLabel().fr(), v.getHourlyRate(), v.getEveningHourlyRate(),
                v.getInvigilationRate(), v.getEveningInvigilationRate(), v.getSupervisionRate(), v.getJuryRate(),
                v.getReporterRate());
    }

    private static TeacherInfo toInfo(Teacher t) {
        return new TeacherInfo(t.getId(), t.getEmployeeNumber(), t.getPerson().fullName(), t.getHourlyRate(),
                t.isActive());
    }

    private static TeachingAssignmentInfo toInfo(TeachingAssignment a) {
        var subject = a.getStudyPlanSubject().getSubject();
        Teacher teacher = a.getTeacher();
        return new TeachingAssignmentInfo(a.getId(), teacher == null ? null : teacher.getId(),
                teacher == null ? null : teacher.getPerson().fullName(), subject.getId(), subject.getCode(),
                subject.getName().fr(), a.getStudyPlanSubject().getId(), a.getSchoolClassId(), a.getAcademicYearId(),
                a.getSessionType(), a.getPlannedHours());
    }

    private static StudyPlanSubjectInfo toInfo(StudyPlanSubject s) {
        Map<AssessmentType, BigDecimal> weights = new EnumMap<>(AssessmentType.class);
        for (SubjectAssessment assessment : s.getAssessments()) {
            weights.put(assessment.getAssessmentType(), assessment.getWeightPercent());
        }
        return new StudyPlanSubjectInfo(s.getId(), s.getSubject().getId(), s.getSubject().getCode(),
                s.getSubject().getName().fr(), s.getCoefficient(), s.getCredits(), weights);
    }
}
