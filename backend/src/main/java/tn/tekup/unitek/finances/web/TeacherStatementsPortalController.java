package tn.tekup.unitek.finances.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.finances.domain.StatementItemKind;
import tn.tekup.unitek.finances.service.TeacherStatementService;
import tn.tekup.unitek.finances.service.TeacherStatementService.Claim;
import tn.tekup.unitek.finances.service.TeacherStatementService.StatementSummary;
import tn.tekup.unitek.finances.service.TeacherStatementService.Statement;
import tn.tekup.unitek.shared.domain.PersonType;
import tn.tekup.unitek.shared.security.CurrentUserProvider;

/**
 * Teacher portal, "États de réalisation": the teacher checks each month of his work, then validates it or flags the
 * lines that are wrong (réclamer). Only months approved by the direction are paid.
 */
@Tag(name = "Portal (teacher) - Statements", description = "Monthly statements: validate a month or claim lines")
@RestController
@RequestMapping("/api/teacher/statements")
class TeacherStatementsPortalController {

    record ApproveRequest(@Size(max = 4000) String comment) {
    }

    record ClaimedLine(@NotNull StatementItemKind kind, @NotNull UUID sourceId,
            @NotBlank @Size(max = 1000) String comment) {
    }

    /** Flagged lines (may be none) and a comment, which also holds the problems on the whole month. */
    record ClaimRequest(@NotNull List<@Valid ClaimedLine> lines, @Size(max = 4000) String comment) {
    }

    private final TeacherStatementService statements;
    private final CurrentUserProvider currentUserProvider;

    TeacherStatementsPortalController(TeacherStatementService statements, CurrentUserProvider currentUserProvider) {
        this.statements = statements;
        this.currentUserProvider = currentUserProvider;
    }

    /** His months, newest first, with their figures, approvals and payment: past semesters stay as history. */
    @GetMapping
    List<StatementSummary> months() {
        return statements.history(teacherId());
    }

    @GetMapping("/{month}")
    Statement statement(@PathVariable String month) {
        return statements.statement(teacherId(), TeacherStatementsController.parseMonth(month));
    }

    @PostMapping("/{month}/approve")
    Statement approve(@PathVariable String month, @Valid @RequestBody(required = false) ApproveRequest r) {
        return statements.teacherApprove(teacherId(), TeacherStatementsController.parseMonth(month),
                r == null ? null : r.comment());
    }

    /** Takes back his approval, until the direction approves the month. */
    @PostMapping("/{month}/withdraw")
    Statement withdraw(@PathVariable String month) {
        return statements.teacherWithdraw(teacherId(), TeacherStatementsController.parseMonth(month));
    }

    @PostMapping("/{month}/claim")
    Statement claim(@PathVariable String month, @Valid @RequestBody ClaimRequest r) {
        return statements.teacherClaim(teacherId(), TeacherStatementsController.parseMonth(month),
                r.lines().stream().map(l -> new Claim(l.kind(), l.sourceId(), l.comment())).toList(), r.comment());
    }

    private UUID teacherId() {
        return currentUserProvider.requirePerson(PersonType.TEACHER);
    }
}
