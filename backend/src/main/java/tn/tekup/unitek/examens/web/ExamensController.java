package tn.tekup.unitek.examens.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Sort;
import tn.tekup.unitek.shared.web.ListQuery;
import tn.tekup.unitek.examens.domain.ExamSessionRepository;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.examens.domain.ExamSessionType;
import tn.tekup.unitek.examens.service.ExamService;
import tn.tekup.unitek.examens.service.ExamService.ExamData;
import tn.tekup.unitek.examens.service.ExamService.InvigilatorData;
import tn.tekup.unitek.examens.service.ExamService.RoomData;
import tn.tekup.unitek.examens.service.GradeService;
import tn.tekup.unitek.examens.service.ReportCardService;
import tn.tekup.unitek.examens.web.ExamPortalController.GradesRequest;
import tn.tekup.unitek.shared.audit.AuditLogger;
import tn.tekup.unitek.examens.web.ExamViews.EvaluationDto;
import tn.tekup.unitek.examens.web.ExamViews.ExamDto;
import tn.tekup.unitek.examens.web.ExamViews.GridDto;
import tn.tekup.unitek.examens.web.ExamViews.ReportCardDto;
import tn.tekup.unitek.examens.web.ExamViews.SessionDto;
import tn.tekup.unitek.shared.domain.AssessmentType;

/** Back-office screens of the Examens et notes module. */
@Tag(name = "Exams & grades (examens)", description = "Exam sessions, calendars, grade grids, report cards")
@RestController
@RequestMapping("/api/examens")
class ExamensController {

    record SessionRequest(@NotBlank String name, @NotNull ExamSessionType sessionType, @NotNull UUID academicPeriodId,
            @NotNull LocalDate startDate, @NotNull LocalDate endDate) {
    }

    record ExamRequest(@NotNull UUID studyPlanSubjectId, @NotNull AssessmentType assessmentType,
            @NotNull LocalDate examDate, @NotNull LocalTime startTime, @NotNull LocalTime endTime,
            @NotEmpty List<UUID> schoolClassIds, List<RoomData> rooms, List<InvigilatorData> invigilators) {
    }

    record ClassPeriodRequest(@NotNull UUID schoolClassId, @NotNull UUID academicPeriodId) {
    }

    record GridRequest(@NotNull UUID teachingAssignmentId, @NotNull UUID academicPeriodId,
            @NotNull AssessmentType assessmentType) {
    }

    private final ExamService exams;
    private final GradeService grades;
    private final AuditLogger audit;
    private final ReportCardService reportCards;
    private final ExamViews views;

    private final ExamSessionRepository sessionRepository;

    private static final ListQuery.Shape SESSIONS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "name", "name", "sessionType", "sessionType",
                    "academicPeriodId", "academicPeriodId", "startDate", "startDate", "endDate", "endDate"),
            List.of("name"), Sort.by(Sort.Direction.DESC, "startDate"));

    ExamensController(ExamService exams, GradeService grades, ReportCardService reportCards, ExamViews views,
            ExamSessionRepository sessionRepository,
            AuditLogger audit) {
        this.audit = audit;
        this.sessionRepository = sessionRepository;
        this.exams = exams;
        this.grades = grades;
        this.reportCards = reportCards;
        this.views = views;
    }

    @GetMapping("/exam-sessions")
    @PreAuthorize("@perm.can('ExamSession', 'READ')")
    Object sessions(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(sessionRepository, SESSIONS, SessionDto::from);
    }

    @PostMapping("/exam-sessions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('ExamSession', 'CREATE')")
    SessionDto createSession(@Valid @RequestBody SessionRequest r) {
        return SessionDto.from(exams.createSession(r.name(), r.sessionType(), r.academicPeriodId(), r.startDate(),
                r.endDate()));
    }

    @PutMapping("/exam-sessions/{id}")
    @PreAuthorize("@perm.can('ExamSession', 'WRITE')")
    @Transactional
    SessionDto updateSession(@PathVariable UUID id, @Valid @RequestBody SessionRequest r) {
        return SessionDto.from(exams.updateSession(id, r.name(), r.sessionType(), r.academicPeriodId(), r.startDate(),
                r.endDate()));
    }

    @PutMapping("/exams/{id}")
    @PreAuthorize("@perm.can('Exam', 'WRITE')")
    @Transactional
    ExamDto updateExam(@PathVariable UUID id, @Valid @RequestBody ExamRequest r) {
        return views.exam(exams.updateExam(id, new ExamData(r.studyPlanSubjectId(), r.assessmentType(), r.examDate(),
                r.startTime(), r.endTime(), r.schoolClassIds(), r.rooms(), r.invigilators())));
    }

    @GetMapping("/exam-sessions/{id}/exams")
    @PreAuthorize("@perm.can('Exam', 'READ')")
    @Transactional(readOnly = true)
    List<ExamDto> examsOf(@PathVariable UUID id) {
        return exams.examsOf(id).stream().map(views::exam).toList();
    }

    @PostMapping("/exam-sessions/{id}/exams")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Exam', 'CREATE')")
    @Transactional
    ExamDto createExam(@PathVariable UUID id, @Valid @RequestBody ExamRequest r) {
        return views.exam(exams.createExam(id, new ExamData(r.studyPlanSubjectId(), r.assessmentType(), r.examDate(),
                r.startTime(), r.endTime(), r.schoolClassIds(), r.rooms(), r.invigilators())));
    }

    @PostMapping("/exam-sessions/{id}/publish")
    @PreAuthorize("@perm.can('ExamSession', 'WRITE')")
    @Transactional
    SessionDto publishSession(@PathVariable UUID id) {
        return SessionDto.from(exams.publish(id));
    }

    @GetMapping("/grade-grids")
    @PreAuthorize("@perm.can('GradeGrid', 'READ')")
    @Transactional(readOnly = true)
    List<GridDto> grids(@RequestParam(required = false) UUID schoolClassId,
            @RequestParam(required = false) UUID academicPeriodId,
            @RequestParam(required = false) List<UUID> academicPeriodIds) {
        // One class and semester, or every grid of the semesters given (the « all grids » list, filtered on screen).
        List<tn.tekup.unitek.examens.domain.GradeGrid> found = schoolClassId != null && academicPeriodId != null
                ? grades.gridsOf(schoolClassId, academicPeriodId)
                : grades.gridsOfPeriods(academicPeriodId != null ? List.of(academicPeriodId)
                        : academicPeriodIds == null ? List.of() : academicPeriodIds).stream()
                        .filter(g -> schoolClassId == null || schoolClassId.equals(g.getSchoolClassId())).toList();
        return found.stream().map(views::grid).toList();
    }

    /** Every assessment of the given periods (a year's semesters), with its figures but not its grades. */
    @GetMapping("/evaluations")
    @PreAuthorize("@perm.can('GradeGrid', 'READ')")
    @Transactional(readOnly = true)
    List<EvaluationDto> evaluations(@RequestParam List<UUID> academicPeriodIds) {
        return views.evaluations(grades.gridsOfPeriods(academicPeriodIds));
    }

    @PostMapping("/grade-grids")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('GradeGrid', 'CREATE')")
    @Transactional
    GridDto createGrid(@Valid @RequestBody GridRequest r) {
        return views.grid(grades.openGrid(r.teachingAssignmentId(), r.academicPeriodId(), r.assessmentType(), null));
    }

    @DeleteMapping("/grade-grids/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@perm.can('GradeGrid', 'DELETE')")
    @Transactional
    void deleteGrid(@PathVariable UUID id) {
        grades.delete(id);
        audit.record("examens", "GRADE_GRID_DELETED", "GradeGrid", id, null);
    }

    /** Grade entry by the administration; a confirmed grid stays locked, as it is for its teacher. */
    @PutMapping("/grade-grids/{id}/grades")
    @PreAuthorize("@perm.can('GradeEntry', 'WRITE')")
    @Transactional
    GridDto saveGrades(@PathVariable UUID id, @Valid @RequestBody GradesRequest r) {
        GridDto saved = views.grid(grades.saveGrades(id, null, r.data()));
        audit.record("examens", "GRADES_ENTERED", "GradeGrid", id, null);
        return saved;
    }

    @PostMapping("/grade-grids/{id}/confirm")
    @PreAuthorize("@perm.can('GradeEntry', 'WRITE')")
    @Transactional
    GridDto confirmGrid(@PathVariable UUID id) {
        GridDto confirmed = views.grid(grades.confirm(id, null));
        audit.record("examens", "GRADES_CONFIRMED", "GradeGrid", id, null);
        return confirmed;
    }

    @PostMapping("/grade-grids/{id}/publish")
    @PreAuthorize("@perm.can('GradeGrid', 'WRITE')")
    @Transactional
    GridDto publishGrid(@PathVariable UUID id) {
        return views.grid(grades.publish(id));
    }

    @PostMapping("/report-cards/generate")
    @PreAuthorize("@perm.can('ReportCard', 'CREATE')")
    @Transactional
    List<ReportCardDto> generate(@Valid @RequestBody ClassPeriodRequest r) {
        return reportCards.generate(r.schoolClassId(), r.academicPeriodId()).stream().map(views::reportCard).toList();
    }

    @GetMapping("/report-cards")
    @PreAuthorize("@perm.can('ReportCard', 'READ')")
    @Transactional(readOnly = true)
    List<ReportCardDto> reportCards(@RequestParam UUID schoolClassId, @RequestParam UUID academicPeriodId) {
        return reportCards.reportCardsOf(schoolClassId, academicPeriodId).stream().map(views::reportCard).toList();
    }

    @PostMapping("/report-cards/unpublish")
    @PreAuthorize("@perm.can('ReportCard', 'WRITE')")
    @Transactional
    List<ReportCardDto> unpublishReportCards(@Valid @RequestBody ClassPeriodRequest r) {
        audit.record("examens", "REPORT_CARDS_UNPUBLISHED", "SchoolClass", r.schoolClassId(), null);
        return reportCards.unpublish(r.schoolClassId(), r.academicPeriodId()).stream().map(views::reportCard).toList();
    }

    @PostMapping("/report-cards/publish")
    @PreAuthorize("@perm.can('ReportCard', 'WRITE')")
    @Transactional
    List<ReportCardDto> publishReportCards(@Valid @RequestBody ClassPeriodRequest r) {
        return reportCards.publish(r.schoolClassId(), r.academicPeriodId()).stream().map(views::reportCard).toList();
    }
}
