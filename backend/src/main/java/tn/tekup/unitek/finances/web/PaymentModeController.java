package tn.tekup.unitek.finances.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.finances.domain.PaymentMode;
import tn.tekup.unitek.finances.domain.PaymentModeStep;
import tn.tekup.unitek.finances.domain.PaymentPeriod;
import tn.tekup.unitek.finances.service.PaymentModeService.PeriodData;
import tn.tekup.unitek.finances.service.PaymentModeService;
import tn.tekup.unitek.finances.service.PaymentModeService.StepData;

/** Modes de paiement (Super Admin → Finances) and moving a student's fee plan to another mode. */
@Tag(name = "Payment modes (finances)", description = "How fees are split: shares, due dates, rest after the diploma")
@RestController
@RequestMapping("/api/finances")
class PaymentModeController {

    private final PaymentModeService service;
    private final FinanceViews views;

    PaymentModeController(PaymentModeService service, FinanceViews views) {
        this.service = service;
        this.views = views;
    }

    record StepDto(int position, BigDecimal percent, Integer dueMonth, Integer dueDay, boolean afterGraduation,
            Integer monthsAfterGraduation, UUID periodId, String periodLabel) {
        static StepDto from(PaymentModeStep s) {
            PaymentPeriod p = s.getPeriod();
            return new StepDto(s.getPosition(), s.getPercent(), s.getDueMonth(), s.getDueDay(), s.isAfterGraduation(),
                    s.getMonthsAfterGraduation(), p == null ? null : p.getId(), p == null ? null : p.getLabel());
        }
    }

    record PeriodDto(UUID id, Long recordNumber, String label, boolean afterStudies, Integer startMonth,
            Integer startDay, Integer endMonth, Integer endDay, Integer startMonthsAfter, Integer endMonthsAfter) {
        static PeriodDto from(PaymentPeriod p) {
            return new PeriodDto(p.getId(), p.getRecordNumber(), p.getLabel(), p.isAfterStudies(), p.getStartMonth(),
                    p.getStartDay(), p.getEndMonth(), p.getEndDay(), p.getStartMonthsAfter(), p.getEndMonthsAfter());
        }
    }

    record PeriodRequest(@Size(max = 120) String label, boolean afterStudies, Integer startMonth, Integer startDay,
            Integer endMonth, Integer endDay, Integer startMonthsAfter, Integer endMonthsAfter) {
        PeriodData data() {
            return new PeriodData(label, afterStudies, startMonth, startDay, endMonth, endDay, startMonthsAfter,
                    endMonthsAfter);
        }
    }

    record PaymentModeDto(UUID id, Long recordNumber, String code, String label, String description, boolean active,
            BigDecimal percentThisYear, List<StepDto> steps) {
        static PaymentModeDto from(PaymentMode m) {
            List<StepDto> steps = m.getSteps().stream().map(StepDto::from).toList();
            BigDecimal thisYear = steps.stream().filter(s -> !s.afterGraduation()).map(StepDto::percent)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            return new PaymentModeDto(m.getId(), m.getRecordNumber(), m.getCode(), m.getLabel(), m.getDescription(),
                    m.isActive(), thisYear, steps);
        }
    }

    record StepRequest(UUID periodId, @NotNull BigDecimal percent) {
        StepData data() {
            return new StepData(periodId, percent);
        }
    }

    record PaymentModeRequest(@Size(max = 20) String code, @Size(max = 200) String label,
            @Size(max = 1000) String description, @NotNull @Size(max = 24) List<@Valid StepRequest> steps) {
        List<StepData> stepData() {
            return steps.stream().map(StepRequest::data).toList();
        }
    }

    record ChangeModeRequest(@NotNull UUID paymentModeId) {
    }

    record ScholarshipRequest(@NotNull java.math.BigDecimal percent) {
    }

    @GetMapping("/payment-modes")
    @PreAuthorize("@perm.can('PaymentMode', 'READ') or @perm.can('PaymentPeriod', 'READ')"
            + " or @perm.can('StudentFeePlan', 'READ') or @perm.can('PreRegistrationRequest', 'WRITE')")
    @Transactional(readOnly = true)
    List<PaymentModeDto> list() {
        return service.all().stream().map(PaymentModeDto::from).toList();
    }

    @GetMapping("/payment-periods")
    @PreAuthorize("@perm.can('PaymentPeriod', 'READ') or @perm.can('PaymentMode', 'READ')")
    @Transactional(readOnly = true)
    List<PeriodDto> periods() {
        return service.periods().stream().map(PeriodDto::from).toList();
    }

    @PostMapping("/payment-periods")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('PaymentPeriod', 'CREATE')")
    PeriodDto createPeriod(@Valid @RequestBody PeriodRequest r) {
        return PeriodDto.from(service.savePeriod(null, r.data()));
    }

    @PutMapping("/payment-periods/{id}")
    @PreAuthorize("@perm.can('PaymentPeriod', 'WRITE')")
    PeriodDto updatePeriod(@PathVariable UUID id, @Valid @RequestBody PeriodRequest r) {
        return PeriodDto.from(service.savePeriod(id, r.data()));
    }

    @PostMapping("/payment-modes")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('PaymentMode', 'CREATE')")
    PaymentModeDto create(@Valid @RequestBody PaymentModeRequest r) {
        return PaymentModeDto.from(service.create(r.code(), r.label(), r.description(), r.stepData()));
    }

    @PutMapping("/payment-modes/{id}")
    @PreAuthorize("@perm.can('PaymentMode', 'WRITE')")
    PaymentModeDto update(@PathVariable UUID id, @Valid @RequestBody PaymentModeRequest r) {
        return PaymentModeDto.from(service.update(id, r.code(), r.label(), r.description(), r.stepData()));
    }

    /** Changes the mode of a student's fee plan; the unpaid rest is split again. */
    @PutMapping("/fee-plans/{planId}/payment-mode")
    @PreAuthorize("@perm.can('StudentFeePlan', 'WRITE')")
    @Transactional
    FinanceViews.FeePlanDto changeMode(@PathVariable UUID planId, @Valid @RequestBody ChangeModeRequest r) {
        return views.plan(service.changeMode(planId, r.paymentModeId()));
    }

    /** Bourse: a share of the year's fees granted by the administration; the rest to pay is split again. */
    @PutMapping("/fee-plans/{planId}/scholarship")
    @PreAuthorize("@perm.can('StudentFeePlan', 'WRITE')")
    @Transactional
    FinanceViews.FeePlanDto scholarship(@PathVariable UUID planId, @Valid @RequestBody ScholarshipRequest r) {
        return views.plan(service.grantScholarship(planId, r.percent()));
    }
}
