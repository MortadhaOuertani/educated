package tn.tekup.unitek.finances.service;

import org.springframework.stereotype.Component;
import tn.tekup.unitek.finances.domain.TeacherPayment;
import tn.tekup.unitek.finances.domain.TeacherPaymentStatus;
import tn.tekup.unitek.shared.archive.ArchiveGuard;
import tn.tekup.unitek.shared.web.BusinessRuleException;

/** Only a cancelled payment can be deleted. */
@Component
class TeacherPaymentArchiveGuard implements ArchiveGuard {

    @Override
    public String type() {
        return "TeacherPayment";
    }

    @Override
    public void check(Object entity) {
        if (((TeacherPayment) entity).getStatus() != TeacherPaymentStatus.CANCELLED) {
            throw new BusinessRuleException("teacherPayment.notCancelled", "Cancel this payment before deleting it.");
        }
    }
}
