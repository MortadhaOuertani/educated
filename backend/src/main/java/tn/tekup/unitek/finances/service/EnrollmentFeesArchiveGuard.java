package tn.tekup.unitek.finances.service;

import java.math.BigDecimal;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.finances.domain.FeePlanStatus;
import tn.tekup.unitek.finances.domain.StudentFeePlanRepository;
import tn.tekup.unitek.shared.archive.ArchiveGuard;
import tn.tekup.unitek.shared.domain.BaseEntity;
import tn.tekup.unitek.shared.web.BusinessRuleException;

/** Deleting an enrollment: refused once something was paid on it, otherwise its fee plan is cancelled with it. */
@Component
class EnrollmentFeesArchiveGuard implements ArchiveGuard {

    private final StudentFeePlanRepository plans;

    EnrollmentFeesArchiveGuard(StudentFeePlanRepository plans) {
        this.plans = plans;
    }

    @Override
    public String type() {
        return "Enrollment";
    }

    @Override
    public void check(Object entity) {
        plans.findByEnrollmentId(((BaseEntity) entity).getId()).ifPresent(plan -> {
            BigDecimal paid = plan.getInstallments().stream().map(i -> i.getPaidAmount().amount())
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            if (paid.signum() > 0) {
                throw new BusinessRuleException("enrollment.paid",
                        "Payments were received for this enrollment: cancel it instead.");
            }
            plan.setStatus(FeePlanStatus.CANCELLED);
        });
    }
}
