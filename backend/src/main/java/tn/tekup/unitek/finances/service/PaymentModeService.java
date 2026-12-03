package tn.tekup.unitek.finances.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.finances.domain.FeePlanStatus;
import tn.tekup.unitek.finances.domain.FeeSchedule;
import tn.tekup.unitek.finances.domain.FeeScheduleRepository;
import tn.tekup.unitek.finances.domain.Installment;
import tn.tekup.unitek.finances.domain.InstallmentStatus;
import tn.tekup.unitek.finances.domain.PaymentMode;
import tn.tekup.unitek.finances.domain.PaymentModeRepository;
import tn.tekup.unitek.finances.domain.PaymentModeStep;
import tn.tekup.unitek.finances.domain.StudentFeePlan;
import tn.tekup.unitek.finances.domain.StudentFeePlanRepository;
import tn.tekup.unitek.parametrage.api.AcademicYearInfo;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.scolarite.api.StudentAdmitted;
import tn.tekup.unitek.shared.domain.Money;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/**
 * Modes de paiement: the staff sets how fees are split (shares of the total, due dates in the year or months after
 * the diploma); an accepted candidate's fee plan follows the mode chosen at the acceptance; a plan can move to
 * another mode, which re-splits what is still to pay.
 */
@Service
@Transactional
public class PaymentModeService {

    private static final BigDecimal HUNDRED = new BigDecimal("100");

    /** One installment of a mode, as the staff writes it. */
    public record StepData(BigDecimal percent, Integer dueMonth, Integer dueDay, boolean afterGraduation,
            Integer monthsAfterGraduation) {
    }

    private final PaymentModeRepository modes;
    private final FeeScheduleRepository schedules;
    private final StudentFeePlanRepository plans;
    private final ParametrageDirectory parametrage;
    private final CurrentUserProvider currentUser;

    public PaymentModeService(PaymentModeRepository modes, FeeScheduleRepository schedules,
            StudentFeePlanRepository plans, ParametrageDirectory parametrage, CurrentUserProvider currentUser) {
        this.modes = modes;
        this.schedules = schedules;
        this.plans = plans;
        this.parametrage = parametrage;
        this.currentUser = currentUser;
    }

    @Transactional(readOnly = true)
    public List<PaymentMode> all() {
        return modes.findAllByOrderByCode();
    }

    @Transactional(readOnly = true)
    public PaymentMode get(UUID id) {
        return modes.findById(id).orElseThrow(() -> new NotFoundException("PaymentMode", id));
    }

    public PaymentMode create(String code, String label, String description, List<StepData> steps) {
        PaymentMode mode = new PaymentMode();
        mode.setActive(true);
        apply(mode, code, label, description, steps);
        return modes.save(mode);
    }

    public PaymentMode update(UUID id, String code, String label, String description, List<StepData> steps) {
        PaymentMode mode = get(id);
        apply(mode, code, label, description, steps);
        return mode;
    }

    /** M1, M2, M3, made once per establishment (the staff can change them). */
    public void ensureDefaults() {
        if (!modes.findAllByOrderByCode().isEmpty()) {
            return;
        }
        create("M1", "Paiement total", "L'étudiant paie la totalité des frais pendant l'année.", List.of(
                step("25", 10), step("25", 12), step("25", 2), step("25", 4)));
        create("M2", "70 % + reste après diplôme",
                "L'étudiant paie 70 % pendant l'année et le reste après le diplôme.", List.of(
                        step("25", 10), step("15", 12), step("15", 2), step("15", 4),
                        new StepData(new BigDecimal("30"), null, null, true, 12)));
        create("M3", "40 % + reste après diplôme",
                "L'étudiant paie 40 % pendant l'année et le reste après le diplôme.", List.of(
                        step("20", 10), step("20", 2), new StepData(new BigDecimal("60"), null, null, true, 12)));
    }

    private static StepData step(String percent, int month) {
        return new StepData(new BigDecimal(percent), month, 15, false, null);
    }

    /** An accepted candidate: the fee plan of their level and year, split by the chosen mode (same transaction). */
    @EventListener
    void on(StudentAdmitted e) {
        PaymentMode mode = modes.findById(e.paymentModeId()).filter(PaymentMode::isActive)
                .orElseThrow(() -> new BusinessRuleException("paymentMode.invalid", "Choose an active payment mode."));
        if (plans.findByEnrollmentId(e.enrollmentId()).isPresent()) {
            return;
        }
        List<FeeSchedule> fees = schedules.findAllByAcademicYearIdAndStudyLevelIdAndActiveTrue(e.academicYearId(),
                e.studyLevelId());
        if (fees.isEmpty()) {
            return; // no fees set yet for this level: the plan is made later from the student's finances page
        }
        AcademicYearInfo year = parametrage.findAcademicYear(e.academicYearId()).orElseThrow();
        BigDecimal total = fees.stream().map(f -> f.getAmount().amount()).reduce(BigDecimal.ZERO, BigDecimal::add);
        StudentFeePlan plan = new StudentFeePlan();
        plan.setStudentId(e.studentId());
        plan.setEnrollmentId(e.enrollmentId());
        plan.setTotalAmount(Money.tnd(total));
        plan.setDiscount(Money.tnd(BigDecimal.ZERO));
        plan.setScholarship(Money.tnd(BigDecimal.ZERO));
        plan.setStatus(FeePlanStatus.ACTIVE);
        plan.setPaymentModeId(mode.getId());
        plan.getBasedOn().addAll(fees);
        addInstallments(plan, mode, year, total, 1);
        plans.save(plan);
    }

    /**
     * Moves a plan to another mode: what was paid stays (a partly paid installment is closed at what was paid), the
     * rest is split again by the new mode. Once something is paid, only an administrator may do it.
     */
    public StudentFeePlan changeMode(UUID planId, UUID modeId) {
        StudentFeePlan plan = plans.findById(planId).orElseThrow(() -> new NotFoundException("StudentFeePlan", planId));
        PaymentMode mode = get(modeId);
        if (!mode.isActive()) {
            throw new BusinessRuleException("paymentMode.invalid", "Choose an active payment mode.");
        }
        if (plan.getStatus() != FeePlanStatus.ACTIVE) {
            throw new BusinessRuleException("feePlan.notActive", "This fee plan is settled or cancelled.");
        }
        BigDecimal paid = plan.getInstallments().stream().map(i -> i.getPaidAmount().amount())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        if (paid.signum() > 0 && !currentUser.require().administrative()) {
            throw new BusinessRuleException("paymentMode.paidAlready",
                    "Payments were received: only a Super Admin can change the mode.");
        }
        List<Installment> unpaid = plan.getInstallments().stream()
                .filter(i -> i.getPaidAmount().amount().signum() == 0).toList();
        plan.getInstallments().removeAll(unpaid);
        for (Installment kept : plan.getInstallments()) {
            if (kept.getStatus() != InstallmentStatus.PAID) {
                kept.setAmount(kept.getPaidAmount());
                kept.setStatus(InstallmentStatus.PAID);
            }
        }
        plans.flush();
        BigDecimal due = plan.getTotalAmount().amount().subtract(plan.getDiscount().amount())
                .subtract(plan.getScholarship().amount()).subtract(paid);
        int next = plan.getInstallments().stream().mapToInt(Installment::getInstallmentNumber).max().orElse(0) + 1;
        if (due.signum() > 0) {
            AcademicYearInfo year = yearOf(plan);
            addInstallments(plan, mode, year, due, next);
        }
        plan.setPaymentModeId(mode.getId());
        return plan;
    }

    private AcademicYearInfo yearOf(StudentFeePlan plan) {
        return plan.getBasedOn().stream().findFirst()
                .flatMap(f -> parametrage.findAcademicYear(f.getAcademicYearId()))
                .or(parametrage::currentAcademicYear)
                .orElseThrow(() -> new BusinessRuleException("feePlan.noYear", "No academic year for this plan."));
    }

    /** Splits {@code amount} by the mode's shares, to the millime; the last installment takes the rounding rest. */
    static List<Installment> split(PaymentMode mode, AcademicYearInfo year, BigDecimal amount, int firstNumber) {
        List<PaymentModeStep> steps = mode.getSteps().stream().sorted(Comparator.comparing(PaymentModeStep::getPosition))
                .toList();
        List<Installment> result = new ArrayList<>();
        BigDecimal given = BigDecimal.ZERO;
        int number = firstNumber;
        for (int index = 0; index < steps.size(); index++) {
            PaymentModeStep step = steps.get(index);
            BigDecimal share = index == steps.size() - 1 ? amount.subtract(given)
                    : amount.multiply(step.getPercent()).divide(HUNDRED, 3, RoundingMode.HALF_UP);
            given = given.add(share);
            Installment installment = new Installment();
            installment.setInstallmentNumber(number++);
            installment.setAmount(Money.tnd(share));
            installment.setPaidAmount(Money.tnd(BigDecimal.ZERO));
            installment.setStatus(InstallmentStatus.DUE);
            if (step.isAfterGraduation()) {
                installment.setDeferred(true);
                installment.setMonthsAfterGraduation(step.getMonthsAfterGraduation());
            } else {
                installment.setDueDate(dueDate(year, step.getDueMonth(), step.getDueDay()));
            }
            result.add(installment);
        }
        return result;
    }

    private static void addInstallments(StudentFeePlan plan, PaymentMode mode, AcademicYearInfo year,
            BigDecimal amount, int firstNumber) {
        for (Installment installment : split(mode, year, amount, firstNumber)) {
            installment.setFeePlan(plan);
            plan.getInstallments().add(installment);
        }
    }

    /** The day of the academic year with that month and day (a month before the start month is in the next year). */
    static LocalDate dueDate(AcademicYearInfo year, int month, int day) {
        int calendarYear = month >= year.startDate().getMonthValue() ? year.startDate().getYear()
                : year.startDate().getYear() + 1;
        YearMonth ym = YearMonth.of(calendarYear, month);
        return ym.atDay(Math.min(day, ym.lengthOfMonth()));
    }

    private void apply(PaymentMode mode, String code, String label, String description, List<StepData> steps) {
        String cleanCode = code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
        if (cleanCode.isEmpty() || cleanCode.length() > 20) {
            throw new BusinessRuleException("paymentMode.code", "Give a code (20 characters at most).");
        }
        modes.findByCodeIgnoreCase(cleanCode).filter(other -> !other.getId().equals(mode.getId())).ifPresent(other -> {
            throw new BusinessRuleException("paymentMode.duplicate", "A payment mode already has this code.");
        });
        if (label == null || label.isBlank()) {
            throw new BusinessRuleException("paymentMode.label", "Give a label.");
        }
        if (steps == null || steps.isEmpty()) {
            throw new BusinessRuleException("paymentMode.steps", "Add at least one installment.");
        }
        BigDecimal sum = BigDecimal.ZERO;
        for (StepData s : steps) {
            if (s.percent() == null || s.percent().signum() <= 0 || s.percent().compareTo(HUNDRED) > 0) {
                throw new BusinessRuleException("paymentMode.percent", "Each installment is between 0 and 100 %.");
            }
            if (s.afterGraduation()) {
                if (s.monthsAfterGraduation() == null || s.monthsAfterGraduation() < 0
                        || s.monthsAfterGraduation() > 120) {
                    throw new BusinessRuleException("paymentMode.afterGraduation",
                            "Give the months after the diploma (0 to 120).");
                }
            } else if (s.dueMonth() == null || s.dueMonth() < 1 || s.dueMonth() > 12 || s.dueDay() == null
                    || s.dueDay() < 1 || s.dueDay() > 31) {
                throw new BusinessRuleException("paymentMode.dueDate", "Give the due day and month of each installment.");
            }
            sum = sum.add(s.percent());
        }
        if (sum.compareTo(HUNDRED) != 0) {
            throw new BusinessRuleException("paymentMode.total", "The installments must make 100 % (now " + sum + " %).");
        }
        mode.setCode(cleanCode);
        mode.setLabel(label.trim());
        mode.setDescription(description == null || description.isBlank() ? null : description.trim());
        mode.getSteps().clear();
        modes.flush();
        int position = 1;
        for (StepData s : steps) {
            PaymentModeStep step = new PaymentModeStep();
            step.setPaymentMode(mode);
            step.setPosition(position++);
            step.setPercent(s.percent());
            step.setAfterGraduation(s.afterGraduation());
            step.setDueMonth(s.afterGraduation() ? null : s.dueMonth());
            step.setDueDay(s.afterGraduation() ? null : s.dueDay());
            step.setMonthsAfterGraduation(s.afterGraduation() ? s.monthsAfterGraduation() : null);
            mode.getSteps().add(step);
        }
    }
}
