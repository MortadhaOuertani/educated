package tn.tekup.unitek.finances.web;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.finances.service.TeacherPaymentService;
import tn.tekup.unitek.finances.web.FinanceViews.TeacherPaymentDto;
import tn.tekup.unitek.finances.web.FinanceViews.TeacherPaymentLineDto;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.domain.PersonType;

/**
 * Teacher portal, "Mes honoraires": the teacher follows what he is paid for during the semester, then checks his
 * sheet: he confirms it, or flags the wrong lines with a comment.
 */
@Tag(name = "Portal (teacher) - Fees", description = "Teacher fees: work paid this semester, sheets to confirm or claim")
@RestController
@RequestMapping("/api/teacher/fees")
class TeacherFeesPortalController {

    /** The semester's paid work so far, and the teacher's sheets (newest first). */
    record MyFeesDto(List<TeacherPaymentLineDto> work, List<TeacherPaymentDto> sheets) {
    }

    record ClaimedLine(@NotNull UUID lineId, @NotBlank @Size(max = 1000) String comment) {
    }

    record ClaimRequest(@NotEmpty List<@Valid ClaimedLine> lines) {
    }

    private final TeacherPaymentService fees;
    private final FinanceViews views;
    private final CurrentUserProvider currentUserProvider;

    TeacherFeesPortalController(TeacherPaymentService fees, FinanceViews views,
            CurrentUserProvider currentUserProvider) {
        this.fees = fees;
        this.views = views;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    @Transactional(readOnly = true)
    MyFeesDto mine(@RequestParam UUID academicPeriodId) {
        UUID teacherId = teacherId();
        return new MyFeesDto(fees.workOf(teacherId, academicPeriodId).stream().map(TeacherPaymentLineDto::from).toList(),
                fees.list(teacherId).stream().map(views::teacherPayment).toList());
    }

    @PostMapping("/{id}/confirm")
    @Transactional
    TeacherPaymentDto confirm(@PathVariable UUID id) {
        return views.teacherPayment(fees.confirm(id, teacherId()));
    }

    @PostMapping("/{id}/claim")
    @Transactional
    TeacherPaymentDto claim(@PathVariable UUID id, @Valid @RequestBody ClaimRequest r) {
        return views.teacherPayment(fees.claim(id, teacherId(),
                r.lines().stream().collect(Collectors.toMap(ClaimedLine::lineId, ClaimedLine::comment))));
    }

    private UUID teacherId() {
        return currentUserProvider.requirePerson(PersonType.TEACHER);
    }
}
