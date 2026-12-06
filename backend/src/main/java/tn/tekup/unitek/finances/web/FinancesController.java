package tn.tekup.unitek.finances.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Sort;
import tn.tekup.unitek.shared.web.ListQuery;
import tn.tekup.unitek.finances.domain.FeeScheduleRepository;
import tn.tekup.unitek.finances.domain.InstallmentRepository;
import tn.tekup.unitek.finances.domain.TeacherPaymentRepository;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.finances.domain.Channel;
import tn.tekup.unitek.finances.domain.FeeType;
import tn.tekup.unitek.finances.domain.PaymentMethod;
import tn.tekup.unitek.finances.service.FeeService;
import tn.tekup.unitek.finances.service.PaymentService;
import tn.tekup.unitek.finances.service.TeacherPaymentService;
import tn.tekup.unitek.finances.web.FinanceViews.FeePlanDto;
import tn.tekup.unitek.finances.web.FinanceViews.FeeScheduleDto;
import tn.tekup.unitek.finances.web.FinanceViews.InstallmentDto;
import tn.tekup.unitek.finances.web.FinanceViews.PaymentDto;
import tn.tekup.unitek.finances.web.FinanceViews.ReminderDto;
import tn.tekup.unitek.finances.web.FinanceViews.StudentAccountDto;
import tn.tekup.unitek.finances.web.FinanceViews.TeacherPaymentDto;

/**
 * Back-office screens of the Finances module. Paying and cancelling teacher payments also check the role's denied
 * actions ("Payer", "Annuler paiements"), so a role can see payments without being allowed to pay.
 */
@Tag(name = "Finances", description = "Fee schedules, fee plans, payments, reminders, teacher payments")
@RestController
@RequestMapping("/api/finances")
class FinancesController {

    record FeeScheduleRequest(@NotNull UUID academicYearId, @NotNull UUID studyLevelId, @NotNull FeeType feeType,
            @NotNull BigDecimal amount, @NotNull Integer installmentsCount) {
    }

    record PaymentRequest(@NotNull UUID studentId, @NotNull BigDecimal amount, @NotNull PaymentMethod method,
            String reference) {
    }

    record ReminderRequest(@NotNull Channel channel, String message) {
    }

    record TeacherPaymentRequest(@NotNull UUID teacherId, @NotNull LocalDate from, @NotNull LocalDate to) {
    }

    record SemesterRequest(@NotNull UUID academicPeriodId) {
    }

    private final FeeService fees;
    private final PaymentService payments;
    private final TeacherPaymentService teacherPayments;
    private final FinanceViews views;

    private final FeeScheduleRepository scheduleRepository;
    private final InstallmentRepository installmentRepository;
    private final TeacherPaymentRepository teacherPaymentRepository;

    // What each list can be filtered and sorted on (query key -> entity field); q searches the listed fields.
    private static final ListQuery.Shape SCHEDULES = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "academicYearId", "academicYearId", "studyLevelId", "studyLevelId",
                    "feeType", "feeType", "amount", "amount.amount", "installmentsCount", "installmentsCount"),
            List.of(), Sort.by("feeType"));
    private static final ListQuery.Shape INSTALLMENTS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "status", "status", "dueDate", "dueDate",
                    "installmentNumber", "installmentNumber", "studentId", "feePlan.studentId"),
            List.of(), Sort.by("dueDate"));
    private static final ListQuery.Shape TEACHER_PAYMENTS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "teacherId", "teacherId", "status", "status",
                    "periodFrom", "periodFrom", "periodTo", "periodTo", "totalHours", "totalHours"),
            List.of(), Sort.by(Sort.Direction.DESC, "createdAt"));

    FinancesController(FeeService fees, PaymentService payments, TeacherPaymentService teacherPayments,
            FinanceViews views, FeeScheduleRepository scheduleRepository, InstallmentRepository installmentRepository,
            TeacherPaymentRepository teacherPaymentRepository) {
        this.scheduleRepository = scheduleRepository;
        this.installmentRepository = installmentRepository;
        this.teacherPaymentRepository = teacherPaymentRepository;
        this.fees = fees;
        this.payments = payments;
        this.teacherPayments = teacherPayments;
        this.views = views;
    }

    @GetMapping("/fee-schedules")
    @PreAuthorize("@perm.can('FeeSchedule', 'READ')")
    @Transactional(readOnly = true)
    Object feeSchedules(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(scheduleRepository, SCHEDULES, FeeScheduleDto::from);
    }

    @PutMapping("/fee-schedules/{id}")
    @PreAuthorize("@perm.can('FeeSchedule', 'WRITE')")
    FeeScheduleDto updateFeeSchedule(@PathVariable UUID id, @Valid @RequestBody FeeScheduleRequest r) {
        return FeeScheduleDto.from(fees.updateSchedule(id, r.studyLevelId(), r.feeType(), r.amount(),
                r.installmentsCount()));
    }

    @PostMapping("/fee-schedules")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('FeeSchedule', 'CREATE')")
    FeeScheduleDto createFeeSchedule(@Valid @RequestBody FeeScheduleRequest r) {
        return FeeScheduleDto.from(fees.createSchedule(r.academicYearId(), r.studyLevelId(), r.feeType(), r.amount(),
                r.installmentsCount()));
    }

    /** One student's balance for the students' list. */
    record StudentBalanceDto(UUID studentId, java.math.BigDecimal balance, java.math.BigDecimal overdue) {
    }

    /** What every student still owes (active plans) and how much of it is late: one call for the students' list. */
    @GetMapping("/student-balances")
    @PreAuthorize("@perm.can('StudentFeePlan', 'READ')")
    @Transactional(readOnly = true)
    List<StudentBalanceDto> studentBalances() {
        return installmentRepository.balancesByStudent(java.time.LocalDate.now()).stream()
                .map(row -> new StudentBalanceDto((UUID) row[0], (java.math.BigDecimal) row[1],
                        (java.math.BigDecimal) row[2]))
                .toList();
    }

    /** Fees and payments of one student. */
    @GetMapping("/students/{id}/account")
    @PreAuthorize("@perm.can('StudentFeePlan', 'READ')")
    @Transactional(readOnly = true)
    StudentAccountDto account(@PathVariable UUID id) {
        return new StudentAccountDto(fees.plansOf(id).stream().map(views::plan).toList(),
                payments.paymentsOf(id).stream().map(PaymentDto::from).toList());
    }

    @PostMapping("/students/{id}/fee-plan")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('StudentFeePlan', 'CREATE')")
    @Transactional
    FeePlanDto createFeePlan(@PathVariable UUID id) {
        return views.plan(fees.createPlanForStudent(id));
    }

    @PostMapping("/payments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Payment', 'CREATE')")
    @Transactional
    PaymentDto recordPayment(@Valid @RequestBody PaymentRequest r) {
        return PaymentDto.from(payments.record(r.studentId(), r.amount(), r.method(), r.reference()));
    }

    @GetMapping("/installments/overdue")
    @PreAuthorize("@perm.can('Installment', 'READ')")
    @Transactional
    Object overdue(@RequestParam Map<String, String> params) {
        payments.overdue(); // marks the late, unpaid installments OVERDUE
        return ListQuery.of(params).with("status", "OVERDUE")
                .answer(installmentRepository, INSTALLMENTS, i -> views.installment(i, true));
    }

    @PostMapping("/installments/{id}/reminders")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('PaymentReminder', 'CREATE')")
    @Transactional
    ReminderDto remind(@PathVariable UUID id, @Valid @RequestBody ReminderRequest r) {
        return ReminderDto.from(payments.remind(id, r.channel(), r.message()));
    }

    @GetMapping("/teacher-payments")
    @PreAuthorize("@perm.can('TeacherPayment', 'READ')")
    @Transactional(readOnly = true)
    Object teacherPayments(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(teacherPaymentRepository, TEACHER_PAYMENTS, views::teacherPayment);
    }

    @PostMapping("/teacher-payments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('TeacherPayment', 'CREATE')")
    @Transactional
    TeacherPaymentDto prepareTeacherPayment(@Valid @RequestBody TeacherPaymentRequest r) {
        return views.teacherPayment(teacherPayments.prepare(r.teacherId(), r.from(), r.to()));
    }

    /** Générer les honoraires du semestre: a sheet for each teacher with unpaid work, sent to him to check. */
    @PostMapping("/teacher-payments/generate")
    @PreAuthorize("@perm.can('TeacherPayment', 'CREATE')")
    @Transactional
    List<TeacherPaymentDto> generateTeacherFees(@Valid @RequestBody SemesterRequest r) {
        return teacherPayments.generateSemester(r.academicPeriodId()).stream().map(views::teacherPayment).toList();
    }

    /**
     * Recalculer after a claim is fixed: the sheet is cancelled and a new one goes back to the teacher. Answers the
     * new sheet, or 204 when nothing is left to pay.
     */
    @PostMapping("/teacher-payments/{id}/recalculate")
    @PreAuthorize("@perm.can('TeacherPayment', 'WRITE')")
    @Transactional
    org.springframework.http.ResponseEntity<TeacherPaymentDto> recalculate(@PathVariable UUID id) {
        return teacherPayments.recalculate(id).map(views::teacherPayment)
                .map(org.springframework.http.ResponseEntity::ok)
                .orElseGet(() -> org.springframework.http.ResponseEntity.noContent().build());
    }

    @PostMapping("/teacher-payments/{id}/pay")
    @PreAuthorize("@perm.can('TeacherPayment', 'WRITE') and @perm.canRunAction('Payer')")
    @Transactional
    TeacherPaymentDto pay(@PathVariable UUID id) {
        return views.teacherPayment(teacherPayments.pay(id));
    }

    /** Rappeler l'enseignant: his sheet still waits for him to check it. */
    @PostMapping("/teacher-payments/{id}/remind")
    @PreAuthorize("@perm.can('TeacherPayment', 'WRITE')")
    @Transactional
    TeacherPaymentDto remind(@PathVariable UUID id) {
        return views.teacherPayment(teacherPayments.remind(id));
    }

    @PostMapping("/teacher-payments/{id}/cancel")
    @PreAuthorize("@perm.can('TeacherPayment', 'WRITE') and @perm.canRunAction('Annuler paiements')")
    @Transactional
    TeacherPaymentDto cancel(@PathVariable UUID id) {
        return views.teacherPayment(teacherPayments.cancel(id));
    }
}
