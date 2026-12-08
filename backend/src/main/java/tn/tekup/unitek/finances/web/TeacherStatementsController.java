package tn.tekup.unitek.finances.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.finances.domain.StatementItemKind;
import tn.tekup.unitek.finances.service.TeacherOvertimeService;
import tn.tekup.unitek.finances.service.TeacherOvertimeService.Overtime;
import tn.tekup.unitek.finances.service.TeacherStatementService;
import tn.tekup.unitek.finances.service.TeacherStatementService.BatchResult;
import tn.tekup.unitek.finances.service.TeacherStatementService.Statement;
import tn.tekup.unitek.finances.service.TeacherStatementService.StatementSummary;
import tn.tekup.unitek.finances.service.TeacherStatementService.TeacherMonth;
import tn.tekup.unitek.shared.web.BusinessRuleException;

/**
 * Honoraires enseignants in the back office: the monthly états de réalisation (correct a duration, comment, send back
 * to the teacher, approve or disapprove) and the heures supplémentaires of the year. Months are written "2026-10".
 */
@Tag(name = "Finances - Teacher fees", description = "Monthly teacher statements and overtime")
@RestController
@RequestMapping("/api/finances")
class TeacherStatementsController {

    record CommentRequest(@Size(max = 4000) String comment) {
    }

    record CorrectionRequest(@NotNull StatementItemKind kind, @NotNull UUID sourceId, Integer minutes) {
    }

    /** A teacher's month in a batch: "2026-10". */
    record MonthRef(@NotNull UUID teacherId, @NotNull String month) {
    }

    record BatchRequest(@NotEmpty @Size(max = 1000) List<@Valid @NotNull MonthRef> months) {
    }

    private final TeacherStatementService statements;
    private final TeacherOvertimeService overtime;

    TeacherStatementsController(TeacherStatementService statements, TeacherOvertimeService overtime) {
        this.statements = statements;
        this.overtime = overtime;
    }

    @GetMapping("/statements")
    @PreAuthorize("@perm.can('TeacherStatement', 'READ')")
    List<StatementSummary> month(@RequestParam String month) {
        return statements.month(parseMonth(month));
    }

    /** A teacher's months, newest first, with their figures, approvals and payment. */
    @GetMapping("/statements/{teacherId}")
    @PreAuthorize("@perm.can('TeacherStatement', 'READ')")
    List<StatementSummary> history(@PathVariable UUID teacherId) {
        return statements.history(teacherId);
    }

    /** Approuver several months at once: those the teachers validated; the others are skipped. */
    @PostMapping("/statements/approve")
    @PreAuthorize("@perm.can('TeacherStatement', 'WRITE')")
    BatchResult approveAll(@Valid @RequestBody BatchRequest r) {
        return statements.approveAll(months(r));
    }

    /** Rappeler several teachers at once: the months waiting for them, without an unread reminder. */
    @PostMapping("/statements/remind")
    @PreAuthorize("@perm.can('TeacherStatement', 'WRITE')")
    BatchResult remindAll(@Valid @RequestBody BatchRequest r) {
        return statements.remindAll(months(r));
    }

    @GetMapping("/statements/{teacherId}/{month}")
    @PreAuthorize("@perm.can('TeacherStatement', 'READ')")
    Statement statement(@PathVariable UUID teacherId, @PathVariable String month) {
        return statements.statement(teacherId, parseMonth(month));
    }

    @PutMapping("/statements/{teacherId}/{month}/comment")
    @PreAuthorize("@perm.can('TeacherStatement', 'WRITE')")
    Statement comment(@PathVariable UUID teacherId, @PathVariable String month,
            @Valid @RequestBody CommentRequest r) {
        return statements.comment(teacherId, parseMonth(month), r.comment());
    }

    /** Corrects the minutes counted for a session or an invigilation; no minutes puts back the recorded ones. */
    @PutMapping("/statements/{teacherId}/{month}/items")
    @PreAuthorize("@perm.can('TeacherStatement', 'WRITE')")
    Statement correct(@PathVariable UUID teacherId, @PathVariable String month,
            @Valid @RequestBody CorrectionRequest r) {
        return statements.correct(teacherId, parseMonth(month), r.kind(), r.sourceId(), r.minutes());
    }

    /** Re-notifier l'enseignant: a reminder that the month waits for his approval. */
    @PostMapping("/statements/{teacherId}/{month}/remind")
    @PreAuthorize("@perm.can('TeacherStatement', 'WRITE')")
    Statement remind(@PathVariable UUID teacherId, @PathVariable String month) {
        return statements.remind(teacherId, parseMonth(month));
    }

    @PostMapping("/statements/{teacherId}/{month}/reopen")
    @PreAuthorize("@perm.can('TeacherStatement', 'WRITE')")
    Statement reopen(@PathVariable UUID teacherId, @PathVariable String month) {
        return statements.reopen(teacherId, parseMonth(month));
    }

    /** Valider pour l'enseignant (Super Admin only). */
    @PostMapping("/statements/{teacherId}/{month}/teacher-approve")
    @PreAuthorize("@perm.can('TeacherStatement', 'WRITE')")
    Statement teacherApprove(@PathVariable UUID teacherId, @PathVariable String month) {
        return statements.teacherApproveFor(teacherId, parseMonth(month));
    }

    /** Désapprouver pour l'enseignant (Super Admin only). */
    @PostMapping("/statements/{teacherId}/{month}/teacher-disapprove")
    @PreAuthorize("@perm.can('TeacherStatement', 'WRITE')")
    Statement teacherDisapprove(@PathVariable UUID teacherId, @PathVariable String month) {
        return statements.teacherDisapproveFor(teacherId, parseMonth(month));
    }

    /** Approuver (direction), once the teacher validated the month. */
    @PostMapping("/statements/{teacherId}/{month}/approve")
    @PreAuthorize("@perm.can('TeacherStatement', 'WRITE')")
    Statement approve(@PathVariable UUID teacherId, @PathVariable String month) {
        return statements.approve(teacherId, parseMonth(month));
    }

    @PostMapping("/statements/{teacherId}/{month}/disapprove")
    @PreAuthorize("@perm.can('TeacherStatement', 'WRITE')")
    Statement disapprove(@PathVariable UUID teacherId, @PathVariable String month) {
        return statements.disapprove(teacherId, parseMonth(month));
    }

    @GetMapping("/overtime")
    @PreAuthorize("@perm.can('TeacherStatement', 'READ')")
    List<Overtime> overtimeOfYear(@RequestParam(required = false) UUID academicYearId) {
        return overtime.all(academicYearId);
    }

    @GetMapping("/overtime/{teacherId}")
    @PreAuthorize("@perm.can('TeacherStatement', 'READ')")
    Overtime overtime(@PathVariable UUID teacherId) {
        return overtime.of(teacherId);
    }

    private static List<TeacherMonth> months(BatchRequest r) {
        return r.months().stream().map(m -> new TeacherMonth(m.teacherId(), parseMonth(m.month()))).toList();
    }

    /** "2026-10" as a month. */
    static YearMonth parseMonth(String value) {
        try {
            return YearMonth.parse(value);
        } catch (DateTimeParseException e) {
            throw new BusinessRuleException("statement.month", "A month is written like 2026-10.");
        }
    }
}
