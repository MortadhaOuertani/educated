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
import tn.tekup.unitek.finances.domain.PaymentPeriod;
import tn.tekup.unitek.finances.domain.PaymentPeriodRepository;
import tn.tekup.unitek.finances.domain.FeeType;
import tn.tekup.unitek.finances.domain.StudentFeePlan;
import tn.tekup.unitek.finances.domain.StudentFeePlanRepository;
import tn.tekup.unitek.parametrage.api.AcademicYearInfo;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.scolarite.api.EnrollmentInfo;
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

    /** One tranche of a mode, as the staff chooses it: a tranche (its dates) and the share of the fees. */
    public record StepData(UUID periodId, BigDecimal percent) {
    }

    /**
     * A tranche as the staff writes it: during the year from a day to a day (month and day), or after the studies
     * from N to M months after the diploma.
     */
    public record PeriodData(String label, boolean afterStudies, Integer startMonth, Integer startDay, Integer endMonth,
            Integer endDay, Integer startMonthsAfter, Integer endMonthsAfter) {
    }

    static final String REGISTRATION_LABEL = "Frais d'inscription";

    private final PaymentModeRepository modes;
    private final PaymentPeriodRepository periods;
    private final FeeScheduleRepository schedules;
    private final StudentFeePlanRepository plans;
    private final ParametrageDirectory parametrage;
    private final CurrentUserProvider currentUser;
    private final FeeService fees;

    public PaymentModeService(PaymentModeRepository modes, FeeScheduleRepository schedules,
            StudentFeePlanRepository plans, ParametrageDirectory parametrage, CurrentUserProvider currentUser,
            FeeService fees, PaymentPeriodRepository periods) {
        this.periods = periods;
        this.fees = fees;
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

    // ---- Tranches

    @Transactional(readOnly = true)
    public List<PaymentPeriod> periods() {
        return periods.findAllByOrderByAfterStudiesAscStartMonthsAfterAscLabelAsc();
    }

    /** Creates (id null) or changes a tranche; the modes using it follow (their next split uses the new dates). */
    public PaymentPeriod savePeriod(UUID id, PeriodData d) {
        String label = d.label() == null ? "" : d.label().trim();
        if (label.isEmpty() || label.length() > 120) {
            throw new BusinessRuleException("paymentPeriod.label", "Give the tranche a name (120 characters at most).");
        }
        periods.findByLabelIgnoreCase(label).filter(other -> !other.getId().equals(id)).ifPresent(other -> {
            throw new BusinessRuleException("paymentPeriod.duplicate", "A tranche already has this name.");
        });
        if (d.afterStudies()) {
            if (d.startMonthsAfter() == null || d.endMonthsAfter() == null || d.startMonthsAfter() < 0
                    || d.endMonthsAfter() > 120 || d.endMonthsAfter() < d.startMonthsAfter()) {
                throw new BusinessRuleException("paymentPeriod.months",
                        "Give the months after the studies: from 0 to 120, the end after the start.");
            }
        } else if (!validDay(d.startMonth(), d.startDay()) || !validDay(d.endMonth(), d.endDay())) {
            throw new BusinessRuleException("paymentPeriod.dates", "Give the first and last day of the tranche.");
        }
        PaymentPeriod period = id == null ? new PaymentPeriod()
                : periods.findById(id).orElseThrow(() -> new NotFoundException("PaymentPeriod", id));
        period.setLabel(label);
        period.setAfterStudies(d.afterStudies());
        period.setStartMonth(d.afterStudies() ? null : d.startMonth());
        period.setStartDay(d.afterStudies() ? null : d.startDay());
        period.setEndMonth(d.afterStudies() ? null : d.endMonth());
        period.setEndDay(d.afterStudies() ? null : d.endDay());
        period.setStartMonthsAfter(d.afterStudies() ? d.startMonthsAfter() : null);
        period.setEndMonthsAfter(d.afterStudies() ? d.endMonthsAfter() : null);
        period = periods.save(period);
        for (PaymentMode mode : modes.findAllByOrderByCode()) {
            for (PaymentModeStep step : mode.getSteps()) {
                if (step.getPeriod() != null && step.getPeriod().getId().equals(period.getId())) {
                    copyDue(step, period);
                }
            }
        }
        return period;
    }

    private static boolean validDay(Integer month, Integer day) {
        return month != null && day != null && month >= 1 && month <= 12 && day >= 1
                && day <= java.time.Month.of(month).maxLength();
    }

    /** M1, M2, M3 and their tranches, made once per establishment (the staff can change them). */
    public void ensureDefaults() {
        linkLegacySteps();
        if (!modes.findAllByOrderByCode().isEmpty()) {
            return;
        }
        PaymentPeriod autumn = defaultPeriod("Septembre → décembre", 9, 1, 12, 15);
        PaymentPeriod winter = defaultPeriod("Janvier → mars", 1, 1, 3, 31);
        PaymentPeriod spring = defaultPeriod("Avril → juin", 4, 1, 6, 30);
        PaymentPeriod afterFirst = defaultAfter("Après les études : mois 1 → 6", 1, 6);
        PaymentPeriod afterSecond = defaultAfter("Après les études : mois 7 → 12", 7, 12);
        create("M1", "Paiement total", "L'étudiant paie la totalité des frais pendant l'année.", List.of(
                step(autumn, "40"), step(winter, "30"), step(spring, "30")));
        create("M2", "70 % + reste après diplôme",
                "L'étudiant paie 70 % pendant l'année et le reste après le diplôme.", List.of(
                        step(autumn, "30"), step(winter, "20"), step(spring, "20"), step(afterSecond, "30")));
        create("M3", "40 % + reste après diplôme",
                "L'étudiant paie 40 % pendant l'année et le reste après le diplôme, en deux tranches.", List.of(
                        step(autumn, "20"), step(winter, "20"), step(afterFirst, "30"), step(afterSecond, "30")));
    }

    private PaymentPeriod defaultPeriod(String label, int startMonth, int startDay, int endMonth, int endDay) {
        return periods.findByLabelIgnoreCase(label).orElseGet(() -> savePeriod(null,
                new PeriodData(label, false, startMonth, startDay, endMonth, endDay, null, null)));
    }

    private PaymentPeriod defaultAfter(String label, int from, int to) {
        return periods.findByLabelIgnoreCase(label).orElseGet(() -> savePeriod(null,
                new PeriodData(label, true, null, null, null, null, from, to)));
    }

    private static StepData step(PaymentPeriod period, String percent) {
        return new StepData(period.getId(), new BigDecimal(percent));
    }

    /** Steps written before the tranches existed get one (the month up to their due day, or their month after). */
    private void linkLegacySteps() {
        for (PaymentMode mode : modes.findAllByOrderByCode()) {
            for (PaymentModeStep step : mode.getSteps()) {
                if (step.getPeriod() != null) {
                    continue;
                }
                if (step.isAfterGraduation()) {
                    int months = step.getMonthsAfterGraduation() == null ? 0 : step.getMonthsAfterGraduation();
                    step.setPeriod(defaultAfter("Après les études : mois " + months, months, months));
                } else if (step.getDueMonth() != null && step.getDueDay() != null) {
                    step.setPeriod(defaultPeriod("Échéance du " + String.format("%02d/%02d", step.getDueDay(),
                            step.getDueMonth()), step.getDueMonth(), 1, step.getDueMonth(), step.getDueDay()));
                }
            }
        }
    }

    /** An accepted candidate: the fee plan of their level and year, split by the chosen mode (same transaction). */
    @EventListener
    void on(StudentAdmitted e) {
        if (plans.findByEnrollmentId(e.enrollmentId()).isPresent()) {
            return;
        }
        if (e.paymentModeId() == null) {
            // No mode yet: the level's usual instalments; the mode is chosen later from the student's file.
            fees.createPlan(new EnrollmentInfo(e.enrollmentId(), e.studentId(), e.academicYearId(), e.studyLevelId(),
                    null));
            return;
        }
        PaymentMode mode = modes.findById(e.paymentModeId()).filter(PaymentMode::isActive)
                .orElseThrow(() -> new BusinessRuleException("paymentMode.invalid", "Choose an active payment mode."));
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
        BigDecimal registration = registrationOf(plan);
        int next = 1;
        if (registration.signum() > 0) {
            plan.getInstallments().add(registrationInstallment(plan, registration, next++));
        }
        addInstallments(plan, mode, year, total.subtract(registration), next);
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
        if (paidOf(plan).signum() > 0 && !currentUser.require().administrative()) {
            throw new BusinessRuleException("paymentMode.paidAlready",
                    "Payments were received: only a Super Admin can change the mode.");
        }
        respread(plan, mode);
        return plan;
    }

    /**
     * Bourse: the administration grants a share of the year's fees (0 to 100 %). What was paid stays; the rest to pay
     * is split again by the plan's mode, or over its unpaid installments when no mode is chosen yet.
     */
    public StudentFeePlan grantScholarship(UUID planId, BigDecimal percent) {
        StudentFeePlan plan = plans.findById(planId).orElseThrow(() -> new NotFoundException("StudentFeePlan", planId));
        if (percent == null || percent.signum() < 0 || percent.compareTo(HUNDRED) > 0) {
            throw new BusinessRuleException("scholarship.percent", "The scholarship is between 0 and 100 %.");
        }
        if (plan.getStatus() != FeePlanStatus.ACTIVE) {
            throw new BusinessRuleException("feePlan.notActive", "This fee plan is settled or cancelled.");
        }
        BigDecimal total = plan.getTotalAmount().amount();
        BigDecimal amount = total.multiply(percent).divide(HUNDRED, 3, RoundingMode.HALF_UP);
        if (paidOf(plan).compareTo(total.subtract(plan.getDiscount().amount()).subtract(amount)) > 0) {
            throw new BusinessRuleException("scholarship.paidAlready",
                    "The student already paid more than what would remain with this scholarship.");
        }
        plan.setScholarshipPercent(percent);
        plan.setScholarship(Money.tnd(amount));
        PaymentMode mode = plan.getPaymentModeId() == null ? null : modes.findById(plan.getPaymentModeId()).orElse(null);
        respread(plan, mode);
        if (plan.getInstallments().stream().allMatch(i -> i.getStatus() == InstallmentStatus.PAID)) {
            plan.setStatus(FeePlanStatus.SETTLED);
        }
        return plan;
    }

    private static BigDecimal paidOf(StudentFeePlan plan) {
        return plan.getInstallments().stream().map(i -> i.getPaidAmount().amount())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    /**
     * What was paid stays (a partly paid installment is closed at what was paid); the rest to pay, after discount and
     * scholarship, is split by {@code mode}, or without a mode evenly over the unpaid installments' dates.
     */
    private void respread(StudentFeePlan plan, PaymentMode mode) {
        BigDecimal paid = paidOf(plan);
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
        if (due.signum() <= 0) {
            return;
        }
        if (mode != null) {
            // The registration fee is paid first and is not split by the mode's tranches.
            BigDecimal registrationLeft = registrationOf(plan).subtract(paid).max(BigDecimal.ZERO).min(due);
            if (registrationLeft.signum() > 0) {
                plan.getInstallments().add(registrationInstallment(plan, registrationLeft, next++));
            }
            if (due.subtract(registrationLeft).signum() > 0) {
                addInstallments(plan, mode, yearOf(plan), due.subtract(registrationLeft), next);
            }
            plan.setPaymentModeId(mode.getId());
            return;
        }
        List<Installment> dated = unpaid.isEmpty() ? List.of(new Installment()) : unpaid;
        BigDecimal share = due.divide(BigDecimal.valueOf(dated.size()), 3, RoundingMode.DOWN);
        for (int index = 0; index < dated.size(); index++) {
            Installment old = dated.get(index);
            Installment installment = new Installment();
            installment.setFeePlan(plan);
            installment.setInstallmentNumber(next + index);
            installment.setDueDate(old.getDueDate() != null || old.isDeferred() ? old.getDueDate() : LocalDate.now());
            installment.setDeferred(old.isDeferred());
            installment.setMonthsAfterGraduation(old.getMonthsAfterGraduation());
            installment.setAmount(Money.tnd(index < dated.size() - 1 ? share
                    : due.subtract(share.multiply(BigDecimal.valueOf(dated.size() - 1)))));
            installment.setPaidAmount(Money.tnd(BigDecimal.ZERO));
            installment.setStatus(InstallmentStatus.DUE);
            plan.getInstallments().add(installment);
        }
    }

    private AcademicYearInfo yearOf(StudentFeePlan plan) {
        return plan.getBasedOn().stream().findFirst()
                .flatMap(f -> parametrage.findAcademicYear(f.getAcademicYearId()))
                .or(parametrage::currentAcademicYear)
                .orElseThrow(() -> new BusinessRuleException("feePlan.noYear", "No academic year for this plan."));
    }

    /** The registration fees (frais d'inscription) the plan is based on: paid apart, not split by the tranches. */
    private static BigDecimal registrationOf(StudentFeePlan plan) {
        return plan.getBasedOn().stream().filter(f -> f.getFeeType() == FeeType.REGISTRATION)
                .map(f -> f.getAmount().amount()).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static Installment registrationInstallment(StudentFeePlan plan, BigDecimal amount, int number) {
        Installment installment = new Installment();
        installment.setFeePlan(plan);
        installment.setInstallmentNumber(number);
        installment.setLabel(REGISTRATION_LABEL);
        installment.setDueDate(LocalDate.now());
        installment.setAmount(Money.tnd(amount));
        installment.setPaidAmount(Money.tnd(BigDecimal.ZERO));
        installment.setStatus(InstallmentStatus.DUE);
        return installment;
    }

    /** The last day of a tranche of the year (a tranche ending before it starts ends the year after). */
    static LocalDate periodEnd(AcademicYearInfo year, PaymentPeriod period) {
        LocalDate start = dueDate(year, period.getStartMonth(), period.getStartDay());
        LocalDate end = dueDate(year, period.getEndMonth(), period.getEndDay());
        return end.isBefore(start) ? end.plusYears(1) : end;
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
            PaymentPeriod period = step.getPeriod();
            if (period != null) {
                installment.setLabel(period.getLabel());
            }
            if (step.isAfterGraduation()) {
                installment.setDeferred(true);
                installment.setMonthsAfterGraduation(step.getMonthsAfterGraduation());
            } else {
                installment.setDueDate(period != null ? periodEnd(year, period)
                        : dueDate(year, step.getDueMonth(), step.getDueDay()));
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
        List<PaymentPeriod> chosen = new ArrayList<>();
        for (StepData s : steps) {
            if (s.percent() == null || s.percent().signum() <= 0 || s.percent().compareTo(HUNDRED) > 0) {
                throw new BusinessRuleException("paymentMode.percent", "Each tranche is between 0 and 100 %.");
            }
            if (s.periodId() == null) {
                throw new BusinessRuleException("paymentMode.period", "Choose the tranche of each share.");
            }
            PaymentPeriod period = periods.findById(s.periodId())
                    .orElseThrow(() -> new NotFoundException("PaymentPeriod", s.periodId()));
            if (chosen.contains(period)) {
                throw new BusinessRuleException("paymentMode.periodTwice", "A tranche is used once in a mode.");
            }
            chosen.add(period);
            sum = sum.add(s.percent());
        }
        if (sum.compareTo(HUNDRED) != 0) {
            throw new BusinessRuleException("paymentMode.total", "The tranches must make 100 % (now " + sum + " %).");
        }
        mode.setCode(cleanCode);
        mode.setLabel(label.trim());
        mode.setDescription(description == null || description.isBlank() ? null : description.trim());
        mode.getSteps().clear();
        modes.flush();
        // In the order they are paid: the year's tranches by date, then the ones after the studies.
        List<StepData> ordered = new ArrayList<>(steps);
        ordered.sort(Comparator.comparing((StepData s) -> chosen.get(steps.indexOf(s)), PERIOD_ORDER));
        int position = 1;
        for (StepData s : ordered) {
            PaymentModeStep step = new PaymentModeStep();
            step.setPaymentMode(mode);
            step.setPosition(position++);
            step.setPercent(s.percent());
            copyDue(step, chosen.get(steps.indexOf(s)));
            mode.getSteps().add(step);
        }
    }

    /** Year tranches first, by their last day from September, then the ones after the studies by month. */
    private static final Comparator<PaymentPeriod> PERIOD_ORDER = Comparator
            .comparing(PaymentPeriod::isAfterStudies)
            .thenComparing(p -> p.isAfterStudies() ? p.getStartMonthsAfter() : (p.getEndMonth() + 3) % 12 * 31 + p.getEndDay());

    /** A step takes its tranche and the tranche's due day (its end). */
    private static void copyDue(PaymentModeStep step, PaymentPeriod period) {
        step.setPeriod(period);
        step.setAfterGraduation(period.isAfterStudies());
        step.setDueMonth(period.isAfterStudies() ? null : period.getEndMonth());
        step.setDueDay(period.isAfterStudies() ? null : period.getEndDay());
        step.setMonthsAfterGraduation(period.isAfterStudies() ? period.getEndMonthsAfter() : null);
    }
}
