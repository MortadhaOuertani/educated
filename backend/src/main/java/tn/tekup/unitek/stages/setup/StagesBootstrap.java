package tn.tekup.unitek.stages.setup;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tn.tekup.unitek.shared.domain.LocalizedText;
import tn.tekup.unitek.shared.security.EstablishmentDirectory;
import tn.tekup.unitek.shared.tenant.TenantContext;
import tn.tekup.unitek.stages.domain.DefenseMention;
import tn.tekup.unitek.stages.domain.DefenseMentionRepository;
import tn.tekup.unitek.stages.domain.InternshipNature;
import tn.tekup.unitek.stages.domain.InternshipNatureRepository;

/**
 * The kinds of internship every establishment starts with, with their minimum duration (3, 6 and 16 weeks), and the usual
 * defense mentions.
 */
@Component
@Order(55)
class StagesBootstrap implements ApplicationRunner {

    private record Nature(String code, String label, boolean requiresDefense, int minWeeks) {
    }

    private static final Nature[] NATURES = {
            new Nature("STAGE-INITIATION", "Stage d'initiation", false, 3),
            new Nature("STAGE-ETE", "Stage d'été", false, 6),
            new Nature("PFE", "Projet de fin d'études", true, 16)};

    private record MentionSeed(String label, int minGrade) {
    }

    /** The usual mentions: 18 Excellent, 16 Très bien, 14 Bien, 12 Assez bien. */
    private static final MentionSeed[] MENTIONS = {
            new MentionSeed("Excellent", 18), new MentionSeed("Très bien", 16), new MentionSeed("Bien", 14),
            new MentionSeed("Assez bien", 12)};

    private final EstablishmentDirectory establishments;
    private final InternshipNatureRepository natures;
    private final DefenseMentionRepository mentions;
    private final TransactionTemplate tx;

    StagesBootstrap(EstablishmentDirectory establishments, InternshipNatureRepository natures,
            DefenseMentionRepository mentions, PlatformTransactionManager transactionManager) {
        this.mentions = mentions;
        this.establishments = establishments;
        this.natures = natures;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        for (var establishmentId : establishments.allEstablishmentIds()) {
            TenantContext.runAs(establishmentId, () -> tx.executeWithoutResult(status -> {
                for (Nature n : NATURES) {
                    if (natures.findByCode(n.code()).isEmpty()) {
                        InternshipNature nature = new InternshipNature();
                        nature.setCode(n.code());
                        nature.setLabel(LocalizedText.of(n.label()));
                        nature.setRequiresDefense(n.requiresDefense());
                        nature.setMinWeeks(n.minWeeks());
                        nature.setRequiresReport(n.requiresDefense());
                        natures.save(nature);
                    }
                }
                if (mentions.count() == 0) {
                    for (MentionSeed m : MENTIONS) {
                        DefenseMention mention = new DefenseMention();
                        mention.setLabel(m.label());
                        mention.setMinGrade(java.math.BigDecimal.valueOf(m.minGrade()));
                        mentions.save(mention);
                    }
                }
            }));
        }
    }
}
