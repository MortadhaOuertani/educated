package tn.tekup.unitek.shared.mail;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

/**
 * Sends plain-text emails. Callers run inside module listeners after the commit: a failure throws, so the event stays
 * not completed and is sent again at the next start (Spring Modulith's event publication registry).
 * With {@code unitek.mail.enabled=false} (tests) the email is only logged.
 */
@Component
public class Mailer {

    private static final Logger log = LoggerFactory.getLogger(Mailer.class);

    private final ObjectProvider<JavaMailSender> sender;
    private final boolean enabled;
    private final String from;

    Mailer(ObjectProvider<JavaMailSender> sender, @Value("${unitek.mail.enabled:true}") boolean enabled,
            @Value("${unitek.mail.from:no-reply@unitek.local}") String from) {
        this.sender = sender;
        this.enabled = enabled;
        this.from = from;
    }

    public void send(String to, String subject, String text) {
        send(to, subject, text, null);
    }

    /** A file sent with the email: a calendar invitation (text/calendar), for example. */
    public record Attachment(String fileName, String contentType, byte[] content) {
    }

    public void send(String to, String subject, String text, Attachment attachment) {
        if (to == null || to.isBlank()) {
            return;
        }
        JavaMailSender mail = sender.getIfAvailable();
        if (!enabled || mail == null) {
            log.info("Email not sent (mail disabled) to {}: {}", to, subject);
            return;
        }
        try {
            MimeMessage message = mail.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, attachment != null, "UTF-8");
            helper.setFrom(from);
            helper.setTo(to.trim());
            helper.setSubject(subject);
            helper.setText(text, false);
            if (attachment != null) {
                helper.addAttachment(attachment.fileName(),
                        new org.springframework.core.io.ByteArrayResource(attachment.content()),
                        attachment.contentType());
            }
            mail.send(message);
        } catch (MessagingException | MailException e) {
            throw new IllegalStateException("Email to " + to + " failed: " + e.getMessage(), e);
        }
    }
}
