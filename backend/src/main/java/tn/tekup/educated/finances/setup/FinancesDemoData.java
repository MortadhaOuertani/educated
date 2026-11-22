package tn.tekup.educated.finances.setup;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tn.tekup.educated.assiduite.api.AttendanceDirectory;
import tn.tekup.educated.finances.domain.Channel;
import tn.tekup.educated.finances.domain.FeeScheduleRepository;
import tn.tekup.educated.finances.domain.FeeType;
import tn.tekup.educated.finances.domain.Installment;
import tn.tekup.educated.finances.domain.Payment;
import tn.tekup.educated.finances.domain.PaymentMethod;
import tn.tekup.educated.finances.domain.StudentFeePlan;
import tn.tekup.educated.finances.service.FeeService;
import tn.tekup.educated.finances.service.PaymentService;
import tn.tekup.educated.finances.service.TeacherPaymentService;
import tn.tekup.educated.parametrage.api.ParametrageDirectory;
import tn.tekup.educated.parametrage.api.SchoolClassInfo;
import tn.tekup.educated.pedagogie.api.TeacherInfo;
import tn.tekup.educated.pedagogie.api.TeachingDirectory;
import tn.tekup.educated.scolarite.api.StudentDirectory;
import tn.tekup.educated.shared.security.DemoDataUser;
import tn.tekup.educated.shared.security.EstablishmentDirectory;
import tn.tekup.educated.shared.tenant.TenantContext;

/**
 * Fees of the two demo levels (registration and tuition in four installments), a fee plan for every demo student,
 * payments made in September to November (some students are up to date, others late), a reminder, and the demo
 * teacher's payments (September paid, October prepared).
 */
@Component
@Order(71)
@ConditionalOnBooleanProperty("educated.bootstrap.demo-extras")
class FinancesDemoData implements ApplicationRunner {

    private final EstablishmentDirectory establishments;
    private final FeeScheduleRepository schedules;
    private final FeeService fees;
    private final PaymentService payments;
    private final TeacherPaymentService teacherPayments;
    private final ParametrageDirectory parametrage;
    private final TeachingDirectory teaching;
    private final StudentDirectory students;
    private final AttendanceDirectory attendance;
    private final TransactionTemplate tx;

    FinancesDemoData(EstablishmentDirectory establishments, FeeScheduleRepository schedules, FeeService fees,
            PaymentService payments, TeacherPaymentService teacherPayments, ParametrageDirectory parametrage,
            TeachingDirectory teaching, StudentDirectory students, AttendanceDirectory attendance,
            PlatformTransactionManager transactionManager) {
        this.establishments = establishments;
        this.schedules = schedules;
        this.fees = fees;
        this.payments = payments;
        this.teacherPayments = teacherPayments;
        this.parametrage = parametrage;
        this.teaching = teaching;
        this.students = students;
        this.attendance = attendance;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        establishments.allEstablishmentIds().stream().findFirst().ifPresent(establishmentId ->
                TenantContext.runAs(establishmentId, () -> DemoDataUser.runAs(DemoDataUser.ID, () ->
                        tx.executeWithoutResult(status -> createFinances()))));
    }

    private void createFinances() {
        var year = parametrage.currentAcademicYear().orElse(null);
        if (year == null || !schedules.findAllByAcademicYearIdOrderByFeeType(year.id()).isEmpty()) {
            return;
        }
        List<SchoolClassInfo> classes = parametrage.schoolClassesOf(year.id());
        classes.stream().map(SchoolClassInfo::studyLevelId).distinct().forEach(levelId -> {
            fees.createSchedule(year.id(), levelId, FeeType.REGISTRATION, new BigDecimal("350"), 1);
            fees.createSchedule(year.id(), levelId, FeeType.TUITION, new BigDecimal("6200"), 4);
        });

        List<UUID> everyone = new ArrayList<>();
        classes.forEach(c -> everyone.addAll(students.studentIdsInClass(c.id())));
        UUID demoStudent = students.findByMatricule("DEMO-0001").map(s -> s.id()).orElse(null);
        int index = 0;
        for (UUID studentId : everyone) {
            StudentFeePlan plan = fees.plansOf(studentId).stream().findFirst()
                    .orElseGet(() -> fees.createPlanForStudent(studentId));
            // How many installments this student has paid: the demo student two of four (November is late).
            int paid = studentId.equals(demoStudent) ? 2 : new int[] {4, 1, 3, 0, 2}[index++ % 5];
            List<Installment> installments = plan.getInstallments().stream()
                    .sorted(Comparator.comparing(Installment::getInstallmentNumber)).toList();
            for (int i = 0; i < paid && i < installments.size(); i++) {
                Installment installment = installments.get(i);
                PaymentMethod method = i == 0 ? PaymentMethod.CARD : PaymentMethod.BANK_TRANSFER;
                Payment payment = payments.record(studentId, installment.getAmount().amount(), method,
                        method == PaymentMethod.BANK_TRANSFER ? "VIR-" + (1000 + index * 10 + i) : null);
                LocalDate paidOn = installment.getDueDate().minusDays(3);
                payment.setPaidAt(paidOn.atTime(10, 30).atZone(ZoneId.systemDefault()).toInstant());
            }
        }
        List<Installment> late = payments.overdue();
        late.stream().filter(i -> demoStudent != null && demoStudent.equals(i.getFeePlan().getStudentId()))
                .findFirst()
                .ifPresent(i -> payments.remind(i.getId(), Channel.EMAIL,
                        "Votre échéance de novembre n'est pas encore réglée. Merci de passer à la caisse."));

        TeacherInfo demoTeacher = teaching.findTeacherByEmployeeNumber("DEMO-T-001").orElse(null);
        if (demoTeacher != null) {
            int startYear = year.startDate().getYear();
            LocalDate septemberStart = LocalDate.of(startYear, 9, 1);
            LocalDate octoberStart = LocalDate.of(startYear, 10, 1);
            if (!attendance.validatedTeacherHours(demoTeacher.id(), septemberStart, septemberStart.plusDays(29))
                    .isEmpty()) {
                var september = teacherPayments.prepare(demoTeacher.id(), septemberStart, septemberStart.plusDays(29));
                teacherPayments.pay(september.getId());
            }
            if (!attendance.validatedTeacherHours(demoTeacher.id(), octoberStart, octoberStart.plusDays(30))
                    .isEmpty()) {
                teacherPayments.prepare(demoTeacher.id(), octoberStart, octoberStart.plusDays(30));
            }
        }
    }
}
