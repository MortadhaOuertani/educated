package tn.tekup.unitek.finances.setup;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tn.tekup.unitek.finances.service.PaymentModeService;
import tn.tekup.unitek.shared.security.EstablishmentDirectory;
import tn.tekup.unitek.shared.tenant.TenantContext;

/** The default payment modes (M1, M2, M3) of every establishment that has none. */
@Component
@Order(50)
class FinancesBootstrap implements ApplicationRunner {

    private final EstablishmentDirectory establishments;
    private final PaymentModeService modes;
    private final TransactionTemplate tx;

    FinancesBootstrap(EstablishmentDirectory establishments, PaymentModeService modes,
            PlatformTransactionManager transactionManager) {
        this.establishments = establishments;
        this.modes = modes;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        for (var establishmentId : establishments.allEstablishmentIds()) {
            TenantContext.runAs(establishmentId, () -> tx.executeWithoutResult(status -> modes.ensureDefaults()));
        }
    }
}
