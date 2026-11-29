package tn.tekup.unitek.examens.web;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.examens.domain.Exam;
import tn.tekup.unitek.examens.domain.ExamSession;
import tn.tekup.unitek.examens.domain.GradeEntry;
import tn.tekup.unitek.examens.domain.GradeGrid;
import tn.tekup.unitek.examens.domain.Invigilation;
import tn.tekup.unitek.examens.domain.ReportCard;
import tn.tekup.unitek.examens.service.ReportCardService;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.parametrage.api.RoomInfo;
import tn.tekup.unitek.parametrage.api.SchoolClassInfo;
import tn.tekup.unitek.pedagogie.api.StudyPlanSubjectInfo;
import tn.tekup.unitek.pedagogie.api.TeacherInfo;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;
import tn.tekup.unitek.scolarite.api.StudentDirectory;
import tn.tekup.unitek.scolarite.api.StudentInfo;

/** Builds the JSON views of the exams module, with subject, class, room, teacher and student names. */
@Component
class ExamViews {

    record SessionDto(UUID id, Long recordNumber, String name, String sessionType, UUID academicPeriodId, LocalDate startDate,
            LocalDate endDate, boolean published) {
        static SessionDto from(ExamSession s) {
            return new SessionDto(s.getId(), s.getRecordNumber(), s.getName(), s.getSessionType().name(), s.getAcademicPeriodId(),
                    s.getStartDate(), s.getEndDate(), s.isPublished());
        }
    }

    record ExamDto(UUID id, Long recordNumber, String subjectCode, String subjectName, String assessmentType, LocalDate examDate,
            LocalTime startTime, LocalTime endTime, Integer durationMinutes, List<String> classCodes,
            List<String> roomCodes, List<String> invigilators, boolean published, UUID studyPlanSubjectId,
            List<UUID> classIds, List<UUID> roomIds, List<UUID> invigilatorIds) {
    }

    record InvigilationDto(UUID examId, String subjectName, LocalDate examDate, LocalTime startTime,
            LocalTime endTime, String roomCode, String role) {
    }

    record GradeRowDto(UUID studentId, String matricule, String fullName, BigDecimal score, String reason,
            String comment) {
    }

    record GridDto(UUID id, Long recordNumber, String subjectCode, String subjectName, UUID schoolClassId, String classCode,
            UUID academicPeriodId, String assessmentType, BigDecimal maxScore, String status, Instant confirmedAt,
            Instant publishedAt, List<GradeRowDto> rows) {
    }

    record EvaluationDto(UUID id, Long recordNumber, String subjectCode, String subjectName, UUID schoolClassId,
            String classCode, UUID academicPeriodId, UUID teacherId, String teacherName, String assessmentType,
            BigDecimal maxScore, String status, Instant confirmedAt, Instant publishedAt, int students, int graded,
            BigDecimal average, BigDecimal lowest, BigDecimal highest) {
    }

    record StudentGradeDto(String subjectCode, String subjectName, String assessmentType, BigDecimal score,
            BigDecimal maxScore, String reason, Instant publishedAt) {
    }

    record SubjectResultDto(String subjectCode, String subjectName, BigDecimal coefficient, BigDecimal average,
            Integer creditsEarned, boolean validated) {
    }

    record ReportCardDto(UUID id, Long recordNumber, UUID studentId, String matricule, String fullName, UUID academicPeriodId,
            BigDecimal average, Integer rankInClass, Integer creditsEarned, String appreciation, boolean published,
            List<SubjectResultDto> subjects) {
    }

    private final TeachingDirectory teaching;
    private final ParametrageDirectory parametrage;
    private final StudentDirectory students;
    private final ReportCardService reportCards;

    ExamViews(TeachingDirectory teaching, ParametrageDirectory parametrage, StudentDirectory students,
            ReportCardService reportCards) {
        this.teaching = teaching;
        this.parametrage = parametrage;
        this.students = students;
        this.reportCards = reportCards;
    }

    ExamDto exam(Exam e) {
        Optional<StudyPlanSubjectInfo> subject = teaching.findStudyPlanSubject(e.getStudyPlanSubjectId());
        return new ExamDto(e.getId(), e.getRecordNumber(), subject.map(StudyPlanSubjectInfo::subjectCode).orElse(null),
                subject.map(StudyPlanSubjectInfo::subjectName).orElse(null), e.getAssessmentType().name(),
                e.getExamDate(), e.getStartTime(), e.getEndTime(), e.getDurationMinutes(),
                e.getClasses().stream().map(c -> classCode(c.getSchoolClassId())).toList(),
                e.getRooms().stream().map(r -> roomCode(r.getRoomId())).distinct().toList(),
                e.getInvigilations().stream().map(i -> teaching.findTeacher(i.getTeacherId())
                        .map(TeacherInfo::fullName).orElse(null)).toList(),
                e.isPublished(), e.getStudyPlanSubjectId(),
                e.getClasses().stream().map(c -> c.getSchoolClassId()).toList(),
                e.getRooms().stream().map(r -> r.getRoomId()).distinct().toList(),
                e.getInvigilations().stream().map(Invigilation::getTeacherId).toList());
    }

    InvigilationDto invigilation(Invigilation i) {
        Exam e = i.getExam();
        return new InvigilationDto(e.getId(), teaching.findStudyPlanSubject(e.getStudyPlanSubjectId())
                .map(StudyPlanSubjectInfo::subjectName).orElse(null), e.getExamDate(), e.getStartTime(),
                e.getEndTime(), roomCode(i.getRoomId()), i.getRole().name());
    }

    /** One row per student of the class, graded or not yet. */
    GridDto grid(GradeGrid g) {
        Map<UUID, GradeEntry> entries = new HashMap<>();
        g.getEntries().forEach(entry -> entries.put(entry.getStudentId(), entry));
        List<GradeRowDto> rows = students.studentIdsInClass(g.getSchoolClassId()).stream().map(studentId -> {
            Optional<StudentInfo> student = students.findStudent(studentId);
            GradeEntry entry = entries.get(studentId);
            return new GradeRowDto(studentId, student.map(StudentInfo::matricule).orElse(null),
                    student.map(StudentInfo::fullName).orElse(null), entry == null ? null : entry.getScore(),
                    entry == null || entry.getReason() == null ? null : entry.getReason().name(),
                    entry == null ? null : entry.getComment());
        }).sorted(Comparator.comparing(GradeRowDto::fullName, Comparator.nullsLast(Comparator.naturalOrder()))).toList();
        Optional<StudyPlanSubjectInfo> subject = teaching.findStudyPlanSubject(g.getStudyPlanSubjectId());
        return new GridDto(g.getId(), g.getRecordNumber(), subject.map(StudyPlanSubjectInfo::subjectCode).orElse(null),
                subject.map(StudyPlanSubjectInfo::subjectName).orElse(null), g.getSchoolClassId(),
                classCode(g.getSchoolClassId()), g.getAcademicPeriodId(), g.getAssessmentType().name(),
                g.getMaxScore(), g.getStatus().name(), g.getConfirmedAt(), g.getPublishedAt(), rows);
    }

    /** Names and class sizes are looked up once each: a year has many grids and few classes, subjects and teachers. */
    List<EvaluationDto> evaluations(List<GradeGrid> grids) {
        Map<UUID, Optional<StudyPlanSubjectInfo>> subjects = new HashMap<>();
        Map<UUID, String> classes = new HashMap<>();
        Map<UUID, Integer> sizes = new HashMap<>();
        Map<UUID, String> teachers = new HashMap<>();
        return grids.stream().map(g -> {
            Optional<StudyPlanSubjectInfo> subject = subjects.computeIfAbsent(g.getStudyPlanSubjectId(),
                    teaching::findStudyPlanSubject);
            List<BigDecimal> scores = g.getEntries().stream().map(GradeEntry::getScore).filter(Objects::nonNull).toList();
            String teacher = g.getTeacherId() == null ? null : teachers.computeIfAbsent(g.getTeacherId(),
                    id -> teaching.findTeacher(id).map(TeacherInfo::fullName).orElse(null));
            return new EvaluationDto(g.getId(), g.getRecordNumber(),
                    subject.map(StudyPlanSubjectInfo::subjectCode).orElse(null),
                    subject.map(StudyPlanSubjectInfo::subjectName).orElse(null), g.getSchoolClassId(),
                    classes.computeIfAbsent(g.getSchoolClassId(), this::classCode), g.getAcademicPeriodId(),
                    g.getTeacherId(), teacher, g.getAssessmentType().name(), g.getMaxScore(), g.getStatus().name(),
                    g.getConfirmedAt(), g.getPublishedAt(),
                    sizes.computeIfAbsent(g.getSchoolClassId(), id -> students.studentIdsInClass(id).size()),
                    g.getEntries().size(),
                    scores.isEmpty() ? null : scores.stream().reduce(BigDecimal.ZERO, BigDecimal::add)
                            .divide(BigDecimal.valueOf(scores.size()), 2, RoundingMode.HALF_UP),
                    scores.stream().min(Comparator.naturalOrder()).orElse(null),
                    scores.stream().max(Comparator.naturalOrder()).orElse(null));
        }).toList();
    }

    StudentGradeDto studentGrade(GradeEntry e) {
        GradeGrid g = e.getGrid();
        Optional<StudyPlanSubjectInfo> subject = teaching.findStudyPlanSubject(g.getStudyPlanSubjectId());
        return new StudentGradeDto(subject.map(StudyPlanSubjectInfo::subjectCode).orElse(null),
                subject.map(StudyPlanSubjectInfo::subjectName).orElse(null), g.getAssessmentType().name(),
                e.getScore(), g.getMaxScore(), e.getReason() == null ? null : e.getReason().name(), g.getPublishedAt());
    }

    ReportCardDto reportCard(ReportCard c) {
        Optional<StudentInfo> student = students.findStudent(c.getStudentId());
        List<SubjectResultDto> subjects = reportCards.resultsOf(c.getId()).stream().map(r -> {
            Optional<StudyPlanSubjectInfo> subject = teaching.findStudyPlanSubject(r.getStudyPlanSubjectId());
            return new SubjectResultDto(subject.map(StudyPlanSubjectInfo::subjectCode).orElse(null),
                    subject.map(StudyPlanSubjectInfo::subjectName).orElse(null),
                    subject.map(StudyPlanSubjectInfo::coefficient).orElse(null), r.getAverage(),
                    r.getCreditsEarned(), r.isValidated());
        }).toList();
        return new ReportCardDto(c.getId(), c.getRecordNumber(), c.getStudentId(), student.map(StudentInfo::matricule).orElse(null),
                student.map(StudentInfo::fullName).orElse(null), c.getAcademicPeriodId(), c.getAverage(),
                c.getRankInClass(), c.getCreditsEarned(), c.getAppreciationText(), c.isPublished(), subjects);
    }

    private String classCode(UUID id) {
        return parametrage.findSchoolClass(id).map(SchoolClassInfo::code).orElse(null);
    }

    private String roomCode(UUID id) {
        return id == null ? null : parametrage.findRoom(id).map(RoomInfo::code).orElse(null);
    }
}
