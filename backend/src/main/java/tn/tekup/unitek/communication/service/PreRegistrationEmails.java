package tn.tekup.unitek.communication.service;

import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import tn.tekup.unitek.scolarite.api.PreRegistrationDecided;
import tn.tekup.unitek.scolarite.api.PreRegistrationSubmitted;
import tn.tekup.unitek.shared.mail.Mailer;
import tn.tekup.unitek.shared.security.EstablishmentDirectory;

/**
 * Emails to candidates: the acknowledgement, and the refusal with its reason. (The acceptance email carries the
 * sign-in details, so the administration module sends it when it makes the account.) Each runs after the commit;
 * a failed email is tried again at the next start. On their own threads and without a transaction: a request never
 * waits for the mail server, and no database connection is held while it answers.
 */
@Component
class PreRegistrationEmails {

    private final Mailer mailer;
    private final EstablishmentDirectory establishments;

    PreRegistrationEmails(Mailer mailer, EstablishmentDirectory establishments) {
        this.mailer = mailer;
        this.establishments = establishments;
    }

    @Async
    @TransactionalEventListener
    void on(PreRegistrationSubmitted e) {
        String school = establishments.nameOf(e.establishmentId()).orElse("");
        mailer.send(e.email(), "Préinscription reçue, dossier n° " + e.fileNumber(), """
                Bonjour %s,

                Nous avons bien reçu votre préinscription à %s. Votre numéro de dossier est %s.
                Nous l'étudions et vous répondrons par email.

                %s
                """.formatted(e.fullName(), school, e.fileNumber(), school));
    }

    @Async
    @TransactionalEventListener
    void on(PreRegistrationDecided e) {
        if (!"REJECTED".equals(e.status())) {
            return;
        }
        String school = establishments.nameOf(e.establishmentId()).orElse("");
        mailer.send(e.email(), "Votre préinscription, dossier n° " + e.fileNumber(), """
                Bonjour %s,

                Nous avons étudié votre préinscription à %s et ne pouvons pas l'accepter.
                Motif : %s

                Pour toute question, répondez à cet email ou contactez la scolarité.

                %s
                """.formatted(e.fullName(), school, e.note() == null ? "non précisé" : e.note(), school));
    }
}
