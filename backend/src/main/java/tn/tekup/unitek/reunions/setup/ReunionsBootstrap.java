package tn.tekup.unitek.reunions.setup;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tn.tekup.unitek.reunions.domain.MeetingCategory;
import tn.tekup.unitek.reunions.domain.MeetingType;
import tn.tekup.unitek.reunions.domain.MeetingTypeRepository;
import tn.tekup.unitek.reunions.domain.RaaTag;
import tn.tekup.unitek.reunions.domain.RaaTagRepository;
import tn.tekup.unitek.shared.security.EstablishmentDirectory;
import tn.tekup.unitek.shared.tenant.TenantContext;

/**
 * The types of meeting of the specification (cahier des charges, annexe), with their frequency and participants,
 * and the RAA tag. In phase 1 the meetings of the DAF stay outside Educated: ADM-01 and ADM-04 start inactive.
 */
@Component
@Order(60)
class ReunionsBootstrap implements ApplicationRunner {

    private record TypeSeed(String code, String label, MeetingCategory category, String frequency,
            String participants, boolean active) {
    }

    private static final MeetingCategory GOV = MeetingCategory.GOVERNANCE;
    private static final MeetingCategory ACA = MeetingCategory.ACADEMIC;
    private static final MeetingCategory ADM = MeetingCategory.ADMINISTRATIVE;

    private static final TypeSeed[] TYPES = {
            new TypeSeed("GOV-01", "Comité de direction / COPIL", GOV,
                    "Hebdomadaire",
                    "Président, directeur général, directeurs de département, DAF, responsable qualité", true),
            new TypeSeed("GOV-02", "Conseil pédagogique", GOV,
                    "Trimestrielle",
                    "Direction, chefs de département, responsables de filière, représentants des enseignants et des étudiants", true),
            new TypeSeed("GOV-03", "Quality Board", GOV,
                    "Mensuelle",
                    "Président, responsable qualité, direction, chefs de département, responsables de processus", true),
            new TypeSeed("GOV-04", "Projet structurel (accréditation, transformation, etc.)", GOV,
                    "Mensuelle",
                    "Sponsor, chefs de projet, membres concernés", true),
            new TypeSeed("ACA-01", "Réunion de département", ACA,
                    "Mensuelle",
                    "Chef de département, enseignants permanents et vacataires", true),
            new TypeSeed("ACA-02", "Réunion de filière", ACA,
                    "Mensuelle",
                    "Responsable de filière, directeur des études, enseignants de la filière", true),
            new TypeSeed("ACA-03", "Conseil de classe", ACA,
                    "2 par semestre",
                    "Responsable de classe, délégués étudiants, scolarité, responsable de communication", true),
            new TypeSeed("ACA-04", "Jury de délibération", ACA,
                    "Fin de semestre et rattrapage",
                    "Président du jury, enseignants, scolarité", true),
            new TypeSeed("ACA-05", "Réunion de pré-rentrée + enseignants", ACA,
                    "Annuelle, parfois semestrielle",
                    "Tous les enseignants, direction, scolarité", true),
            new TypeSeed("ACA-06", "Réunion de clôture + enseignants", ACA,
                    "Annuelle, parfois semestrielle",
                    "Tous les enseignants, direction, scolarité", true),
            new TypeSeed("ACA-07", "Commission PFE et stages", ACA,
                    "Trimestrielle",
                    "Responsable des stages, encadrants académiques, représentants des entreprises", true),
            new TypeSeed("ACA-08", "Commission d'admission et d'équivalences", ACA,
                    "Selon les campagnes",
                    "Direction des études, chefs de département, scolarité", true),
            new TypeSeed("ACA-09", "Réunion recherche (conseil scientifique, laboratoires)", ACA,
                    "Trimestrielle",
                    "Directeur de la recherche, chercheurs, doctorants", true),
            new TypeSeed("ACA-10", "Réunion avec partenaires (industriels, universités)", ACA,
                    "Selon les besoins",
                    "Direction, responsable des relations entreprises, partenaires", true),
            new TypeSeed("ADM-01", "Coordination DAF", ADM,
                    "Hebdomadaire",
                    "Directeur administratif et financier, responsables de services (finance, RH, achats)", false),
            new TypeSeed("ADM-02", "Réunion du service scolarité", ADM,
                    "Bimensuelle",
                    "Responsable scolarité, équipe scolarité", true),
            new TypeSeed("ADM-03", "Réunion RH", ADM,
                    "Mensuelle",
                    "Responsable RH, DAF, direction (selon les sujets)", true),
            new TypeSeed("ADM-04", "Suivi budgétaire et financier", ADM,
                    "Trimestrielle",
                    "DAF, direction, responsable financier", false),
            new TypeSeed("ADM-05", "Réunion du service informatique et du système d'information", ADM,
                    "Mensuelle",
                    "Responsable SI, équipe SI, référents des services (administration, stages, etc.)", true),
            new TypeSeed("ADM-06", "Relations internationales et mobilité", ADM,
                    "Mensuelle",
                    "Responsable du bureau international, scolarité, chefs de département", true),
            new TypeSeed("ADM-07", "Communication et admissions", ADM,
                    "Mensuelle, renforcée en période de recrutement",
                    "Responsable communication, admissions, direction", true),
            new TypeSeed("ADM-08", "Hygiène, sécurité et maintenance", ADM,
                    "Trimestrielle",
                    "Responsable logistique, sécurité, DAF", true),
            new TypeSeed("ADM-09", "Réunion générale du personnel", ADM,
                    "Semestrielle",
                    "Tout le personnel, direction", true)};

    /** The tag the specification gives as an example. */
    static final String RAA_TAG = "À intégrer au RAA";

    private final EstablishmentDirectory establishments;
    private final MeetingTypeRepository types;
    private final RaaTagRepository tags;
    private final TransactionTemplate tx;

    ReunionsBootstrap(EstablishmentDirectory establishments, MeetingTypeRepository types, RaaTagRepository tags,
            PlatformTransactionManager transactionManager) {
        this.establishments = establishments;
        this.types = types;
        this.tags = tags;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        for (var establishmentId : establishments.allEstablishmentIds()) {
            TenantContext.runAs(establishmentId, () -> tx.executeWithoutResult(status -> {
                for (TypeSeed seed : TYPES) {
                    if (types.findByCode(seed.code()).isEmpty()) {
                        MeetingType t = new MeetingType();
                        t.setCode(seed.code());
                        t.setLabel(seed.label());
                        t.setCategory(seed.category());
                        t.setFrequencyHint(seed.frequency());
                        t.setParticipantsHint(seed.participants());
                        t.setActive(seed.active());
                        types.save(t);
                    }
                }
                if (tags.findAllByLabelIgnoreCase(RAA_TAG).isEmpty() && tags.count() == 0) {
                    RaaTag tag = new RaaTag();
                    tag.setLabel(RAA_TAG);
                    tag.setDescription("Élément, réalisation ou décision à reprendre dans le rapport annuel d'activité.");
                    tags.save(tag);
                }
            }));
        }
    }
}
