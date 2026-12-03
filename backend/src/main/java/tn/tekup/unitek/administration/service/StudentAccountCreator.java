package tn.tekup.unitek.administration.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import tn.tekup.unitek.administration.domain.Role;
import tn.tekup.unitek.administration.domain.RoleRepository;
import tn.tekup.unitek.administration.domain.UserAccountRepository;
import tn.tekup.unitek.shared.events.AccountRequested;
import tn.tekup.unitek.shared.mail.Mailer;
import tn.tekup.unitek.shared.security.EstablishmentDirectory;
import tn.tekup.unitek.shared.tenant.TenantContext;

/**
 * Makes the sign-in account of an accepted candidate. Not transactional itself: the establishment is set first, then
 * each step opens its own transaction in it (a transaction opened earlier would not see the establishment's roles).
 */
@Component
class StudentAccountCreator {

    private static final Logger log = LoggerFactory.getLogger(StudentAccountCreator.class);

    private final UserAccountRepository accounts;
    private final RoleRepository roles;
    private final RoleAdministration administration;
    private final EstablishmentDirectory establishments;
    private final Mailer mailer;
    private final String portalUrl;

    StudentAccountCreator(UserAccountRepository accounts, RoleRepository roles, RoleAdministration administration,
            EstablishmentDirectory establishments, Mailer mailer,
            @Value("${unitek.portal.student-url:http://localhost:4200}") String portalUrl) {
        this.accounts = accounts;
        this.roles = roles;
        this.administration = administration;
        this.establishments = establishments;
        this.mailer = mailer;
        this.portalUrl = portalUrl;
    }

    /**
     * Creates the sign-in account of an accepted candidate and emails the sign-in details. Runs after the commit, on
     * its own thread; if Keycloak or the mail server fails, the event is kept and tried again at the next start.
     */
    @Async
    @TransactionalEventListener
    void on(AccountRequested e) {
        TenantContext.runAs(e.establishmentId(), () -> {
            if (accounts.findByUsernameIgnoreCase(e.username()).isPresent()) {
                return; // already made (the event was replayed)
            }
            Role role = roles.findByName(e.roleName()).orElseThrow(() -> new IllegalStateException(
                    "Role " + e.roleName() + " missing in establishment " + e.establishmentId()));
            var created = administration.createUser(e.username(), e.email(), e.firstName(), e.lastName(),
                    e.personType(), e.personId(), role.getId());
            String school = establishments.nameOf(e.establishmentId()).orElse("");
            mailer.send(e.email(), "Votre compte étudiant " + school, """
                    Bonjour %s,

                    Votre préinscription est acceptée : votre compte étudiant %s est prêt.

                    Adresse : %s
                    Identifiant : %s
                    Mot de passe provisoire : %s

                    Vous devrez choisir votre propre mot de passe à la première connexion.
                    Dans votre espace, ajoutez les pièces de votre dossier et consultez vos frais.
                    Votre inscription sera validée après votre paiement et le choix de votre classe.

                    %s
                    """.formatted(e.firstName(), school, portalUrl, e.username(), created.temporaryPassword(),
                    school));
            log.info("Student account {} created for {}", e.username(), e.personId());
        });
    }
}
