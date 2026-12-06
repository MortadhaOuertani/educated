package tn.tekup.unitek.finances.domain;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface InstallmentRepository extends JpaRepository<Installment, UUID>, JpaSpecificationExecutor<Installment> {

    List<Installment> findAllByDueDateBeforeAndStatusNotOrderByDueDate(LocalDate date, InstallmentStatus status);

    /**
     * Per student, on their active fee plans: what is left to pay and, of it, what is past its due date (a deferred
     * installment has no date, so it is never late). Rows: studentId, balance, overdue.
     */
    @org.springframework.data.jpa.repository.Query("""
            select p.studentId, sum(i.amount.amount - coalesce(i.paidAmount.amount, 0)),
                   sum(case when i.dueDate < :today then i.amount.amount - coalesce(i.paidAmount.amount, 0) else 0 end)
            from Installment i join i.feePlan p
            where p.status = tn.tekup.unitek.finances.domain.FeePlanStatus.ACTIVE
              and i.status <> tn.tekup.unitek.finances.domain.InstallmentStatus.PAID
            group by p.studentId""")
    List<Object[]> balancesByStudent(java.time.LocalDate today);
}
