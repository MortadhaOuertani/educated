package tn.tekup.unitek.communication.api;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tn.tekup.unitek.communication.domain.NotificationType;
import tn.tekup.unitek.communication.service.NotificationService;
import tn.tekup.unitek.shared.mail.Mailer;

/**
 * Tells the people of a meeting (réunions module) what changed: an Educated notification, saved with the caller's
 * change, and an e-mail sent once that change is committed. A failed e-mail is logged, never undoes the change.
 */
@Service
@Transactional
public class MeetingNotices {

    private static final Logger log = LoggerFactory.getLogger(MeetingNotices.class);

    /** An e-mail to send: address, subject, text and an optional calendar invitation (.ics). */
    public record Mail(String to, String subject, String text, String icsFileName, String ics) {
    }

    private final NotificationService notifications;
    private final Mailer mailer;

    MeetingNotices(NotificationService notifications, Mailer mailer) {
        this.notifications = notifications;
        this.mailer = mailer;
    }

    /** Notifies these accounts; the notification opens {@code link} ("/reunions/{id}"). */
    public void notify(Collection<UUID> userIds, String title, String body, String targetType, UUID targetId,
            String link) {
        if (!userIds.isEmpty()) {
            notifications.notifyUsers(userIds, NotificationType.MEETING, title, body, targetType, targetId, link);
        }
    }

    /** Sends the e-mails after the commit (right away outside a transaction: the reminders job). */
    public void mail(List<Mail> mails) {
        if (mails.isEmpty()) {
            return;
        }
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    send(mails);
                }
            });
        } else {
            send(mails);
        }
    }

    private void send(List<Mail> mails) {
        for (Mail m : mails) {
            try {
                Mailer.Attachment invite = m.ics() == null ? null
                        : new Mailer.Attachment(m.icsFileName(), "text/calendar; charset=UTF-8; method="
                                + methodOf(m.ics()), m.ics().getBytes(java.nio.charset.StandardCharsets.UTF_8));
                mailer.send(m.to(), m.subject(), m.text(), invite);
            } catch (RuntimeException e) {
                log.warn("Meeting e-mail to {} not sent: {}", m.to(), e.getMessage());
            }
        }
    }

    private static String methodOf(String ics) {
        return ics.contains("METHOD:CANCEL") ? "CANCEL" : ics.contains("METHOD:REQUEST") ? "REQUEST" : "PUBLISH";
    }
}
