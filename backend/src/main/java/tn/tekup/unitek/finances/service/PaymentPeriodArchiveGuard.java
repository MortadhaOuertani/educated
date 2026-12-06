package tn.tekup.unitek.finances.service;

import org.springframework.stereotype.Component;
import tn.tekup.unitek.finances.domain.PaymentModeRepository;
import tn.tekup.unitek.finances.domain.PaymentPeriod;
import tn.tekup.unitek.shared.archive.ArchiveGuard;
import tn.tekup.unitek.shared.web.BusinessRuleException;

/** A tranche used by a payment mode cannot be deleted: remove it from the mode first. */
@Component
class PaymentPeriodArchiveGuard implements ArchiveGuard {

    private final PaymentModeRepository modes;

    PaymentPeriodArchiveGuard(PaymentModeRepository modes) {
        this.modes = modes;
    }

    @Override
    public String type() {
        return "PaymentPeriod";
    }

    @Override
    public void check(Object entity) {
        PaymentPeriod period = (PaymentPeriod) entity;
        boolean used = modes.findAllByOrderByCode().stream().flatMap(m -> m.getSteps().stream())
                .anyMatch(s -> s.getPeriod() != null && s.getPeriod().getId().equals(period.getId()));
        if (used) {
            throw new BusinessRuleException("paymentPeriod.used", "A payment mode uses this tranche.");
        }
    }
}
