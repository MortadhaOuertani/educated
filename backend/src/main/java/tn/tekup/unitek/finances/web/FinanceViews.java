package tn.tekup.unitek.finances.web;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.finances.domain.FeeSchedule;
import tn.tekup.unitek.finances.domain.Installment;
import tn.tekup.unitek.finances.domain.Payment;
import tn.tekup.unitek.finances.domain.PaymentReminder;
import tn.tekup.unitek.finances.domain.StudentFeePlan;
import tn.tekup.unitek.finances.domain.TeacherPayment;
import tn.tekup.unitek.finances.domain.TeacherPaymentLine;
import tn.tekup.unitek.pedagogie.api.TeacherPayTerms;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;
import tn.tekup.unitek.scolarite.api.StudentDirectory;
import tn.tekup.unitek.scolarite.api.StudentInfo;

/** Builds the JSON views of the finances module. Amounts are in TND with 3 decimals. */
@Component
class FinanceViews {

    record FeeScheduleDto(UUID id, Long recordNumber, UUID academicYearId, UUID studyLevelId, String feeType, BigDecimal amount,
            Integer installmentsCount, boolean active) {
        static FeeScheduleDto from(FeeSchedule f) {
            return new FeeScheduleDto(f.getId(), f.getRecordNumber(), f.getAcademicYearId(), f.getStudyLevelId(), f.getFeeType().name(),
                    f.getAmount().amount(), f.getInstallmentsCount(), f.isActive());
        }
    }

    record InstallmentDto(UUID id, Long recordNumber, Integer number, LocalDate dueDate, BigDecimal amount, BigDecimal paidAmount,
            String status, String matricule, String studentName, boolean deferred, Integer monthsAfterGraduation,
            String label) {
    }

    record FeePlanDto(UUID id, Long recordNumber, UUID studentId, UUID enrollmentId, BigDecimal totalAmount, BigDecimal paidAmount,
            String status, List<InstallmentDto> installments, UUID paymentModeId, List<FeeLineDto> fees,
            BigDecimal scholarshipPercent, BigDecimal scholarshipAmount) {
    }

    /** One fee of the level the plan's total adds up (« Frais par niveau »). */
    record FeeLineDto(String feeType, BigDecimal amount) {
    }

    record PaymentDto(UUID id, Long recordNumber, UUID studentId, BigDecimal amount, Instant paidAt, String method, String reference,
            String receiptNumber) {
        static PaymentDto from(Payment p) {
            return new PaymentDto(p.getId(), p.getRecordNumber(), p.getStudentId(), p.getAmount().amount(), p.getPaidAt(),
                    p.getMethod().name(), p.getReference(), p.getReceiptNumber());
        }
    }

    record ReminderDto(UUID id, Long recordNumber, UUID installmentId, Integer level, String channel, String message, Instant sentAt) {
        static ReminderDto from(PaymentReminder r) {
            return new ReminderDto(r.getId(), r.getRecordNumber(), r.getInstallment().getId(), r.getReminderLevel(), r.getChannel().name(),
                    r.getMessage(), r.getSentAt());
        }
    }

    record StudentAccountDto(List<FeePlanDto> plans, List<PaymentDto> payments) {
    }

    /**
     * One piece of paid work: its kind (TEACHING_EVENING, SUPERVISION...), day, hours or count, price and amount, and
     * the teacher's comment when he says it is wrong. {@code id} is null for work not in a sheet yet.
     */
    record TeacherPaymentLineDto(UUID id, String kind, UUID sourceId, LocalDate workDate, BigDecimal quantity,
            BigDecimal rate, BigDecimal amount, String label, String claimComment) {
        static TeacherPaymentLineDto from(TeacherPaymentLine l) {
            return new TeacherPaymentLineDto(l.getId(), l.getKind().name(), l.getSourceId(), l.getWorkDate(),
                    l.getQuantity(), l.getRate(), l.getAmount().amount(), l.getLabel(), l.getClaimComment());
        }
    }

    record TeacherPaymentDto(UUID id, Long recordNumber, UUID teacherId, String teacherName, String gradeLabel,
            Boolean permanent, UUID academicPeriodId, LocalDate periodFrom, LocalDate periodTo, BigDecimal totalHours,
            BigDecimal totalAmount, String status, Instant confirmedAt, Instant claimedAt, Instant paidAt,
            List<TeacherPaymentLineDto> lines, String employeeNumber, Instant createdAt) {
    }

    private final StudentDirectory students;
    private final TeachingDirectory teaching;

    FinanceViews(StudentDirectory students, TeachingDirectory teaching) {
        this.students = students;
        this.teaching = teaching;
    }

    FeePlanDto plan(StudentFeePlan p) {
        List<InstallmentDto> installments = p.getInstallments().stream()
                .sorted(Comparator.comparing(Installment::getInstallmentNumber))
                .map(i -> installment(i, false))
                .toList();
        BigDecimal paid = p.getInstallments().stream().map(i -> i.getPaidAmount().amount())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return new FeePlanDto(p.getId(), p.getRecordNumber(), p.getStudentId(), p.getEnrollmentId(), p.getTotalAmount().amount(), paid,
                p.getStatus().name(), installments, p.getPaymentModeId(),
                p.getBasedOn().stream().sorted(Comparator.comparing(FeeSchedule::getFeeType))
                        .map(f -> new FeeLineDto(f.getFeeType().name(), f.getAmount().amount())).toList(),
                p.getScholarshipPercent(), p.getScholarship().amount());
    }

    InstallmentDto installment(Installment i, boolean withStudent) {
        Optional<StudentInfo> student = withStudent ? students.findStudent(i.getFeePlan().getStudentId())
                : Optional.empty();
        return new InstallmentDto(i.getId(), i.getRecordNumber(), i.getInstallmentNumber(), i.getDueDate(), i.getAmount().amount(),
                i.getPaidAmount().amount(), i.getStatus().name(), student.map(StudentInfo::matricule).orElse(null),
                student.map(StudentInfo::fullName).orElse(null), i.isDeferred(), i.getMonthsAfterGraduation(),
                i.getLabel());
    }

    TeacherPaymentDto teacherPayment(TeacherPayment p) {
        var terms = teaching.payTermsOf(p.getTeacherId());
        return new TeacherPaymentDto(p.getId(), p.getRecordNumber(), p.getTeacherId(),
                terms.map(TeacherPayTerms::fullName).orElse(null), terms.map(TeacherPayTerms::gradeLabel).orElse(null),
                terms.map(TeacherPayTerms::permanent).orElse(null), p.getAcademicPeriodId(), p.getPeriodFrom(),
                p.getPeriodTo(), p.getTotalHours(), p.getTotalAmount().amount(), p.getStatus().name(),
                p.getConfirmedAt(), p.getClaimedAt(), p.getPaidAt(),
                p.getLines().stream().sorted(java.util.Comparator.comparing(TeacherPaymentLine::getWorkDate))
                        .map(TeacherPaymentLineDto::from).toList(),
                terms.map(TeacherPayTerms::employeeNumber).orElse(null), p.getCreatedAt());
    }
}
