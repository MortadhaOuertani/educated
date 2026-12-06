package tn.tekup.unitek.communication.service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.communication.domain.Message;
import tn.tekup.unitek.communication.domain.MessageAttachment;
import tn.tekup.unitek.communication.domain.MessageCategory;
import tn.tekup.unitek.communication.domain.MessageRecipient;
import tn.tekup.unitek.communication.domain.MessageRecipientRepository;
import tn.tekup.unitek.communication.domain.MessageRepository;
import tn.tekup.unitek.communication.domain.NotificationType;
import tn.tekup.unitek.communication.service.RecipientDirectory.Catalogue;
import tn.tekup.unitek.communication.service.RecipientDirectory.Mode;
import tn.tekup.unitek.shared.domain.Audience;
import tn.tekup.unitek.shared.security.CurrentUser;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/**
 * The messagerie of the three portals: messages with a subject, recipients chosen among groups and people (see
 * {@link RecipientDirectory}), attachments, drafts and replies. Each person receives a message once, however many of
 * the chosen groups they belong to.
 */
@Service
@Transactional
public class MailService {

    public record MailData(String subject, String body, List<String> targets, List<UUID> fileIds, UUID replyToId) {
    }

    /** A message opened by the signed-in user, with the replies they may see. */
    public record Opened(Message message, boolean received, List<Message> replies) {
    }

    private final MessageRepository messages;
    private final MessageRecipientRepository recipients;
    private final RecipientDirectory directory;
    private final NotificationService notifications;
    private final CommunicationFiles files;
    private final CurrentUserProvider currentUser;

    public MailService(MessageRepository messages, MessageRecipientRepository recipients,
            RecipientDirectory directory, NotificationService notifications, CommunicationFiles files,
            CurrentUserProvider currentUser) {
        this.messages = messages;
        this.recipients = recipients;
        this.directory = directory;
        this.notifications = notifications;
        this.files = files;
        this.currentUser = currentUser;
    }

    /** Sends the message (a saved draft when draftId is given): everyone reached by the targets receives it once. */
    public Message send(MailData data, UUID draftId) {
        CurrentUser me = currentUser.require();
        requireText(data);
        Catalogue catalogue = directory.catalogue(me);
        Message message = draftId == null ? new Message() : myDraft(draftId);
        List<String> targets;
        Set<UUID> userIds;
        if (data.replyToId() != null) {
            Message original = receivedOrSent(data.replyToId(), me.userId());
            UUID to = original.getCreatedByUserId();
            if (to == null || to.equals(me.userId())) {
                throw new BusinessRuleException("message.replyToSelf", "Vous ne pouvez pas répondre à votre propre message.");
            }
            targets = List.of(catalogue.keyOf(to));
            userIds = Set.of(to);
            message.setReplyTo(original);
        } else {
            targets = catalogue.check(data.targets(), Mode.MESSAGE);
            userIds = catalogue.userIds(targets);
        }
        if (userIds.isEmpty()) {
            throw new BusinessRuleException("message.noRecipient",
                    "Aucun de ces destinataires n'a encore de compte : le message ne peut pas être envoyé.");
        }
        fill(message, data, targets);
        message.setDraft(false);
        message.setSentAt(Instant.now());
        for (UUID userId : userIds) {
            MessageRecipient recipient = new MessageRecipient();
            recipient.setMessage(message);
            recipient.setRecipientUserId(userId);
            recipient.setDeliveredAt(message.getSentAt());
            message.getRecipients().add(recipient);
        }
        message = messages.save(message);
        notifications.notifyUsers(userIds, NotificationType.MESSAGE, message.getSubject(), "Nouveau message",
                "Message", message.getId(), "/messages");
        return message;
    }

    /** Keeps the message as a draft: only the targets this user may choose are kept, nothing is sent. */
    public Message saveDraft(MailData data, UUID draftId) {
        CurrentUser me = currentUser.require();
        Message message = draftId == null ? new Message() : myDraft(draftId);
        Catalogue catalogue = directory.catalogue(me);
        List<String> targets = data.targets() == null || data.targets().isEmpty() ? List.of()
                : catalogue.check(data.targets(), Mode.MESSAGE);
        fill(message, data, targets);
        if (message.getSubject() == null || message.getSubject().isBlank()) {
            message.setSubject("(Sans objet)");
        }
        message.setDraft(true);
        return messages.save(message);
    }

    public void deleteDraft(UUID id) {
        Message draft = myDraft(id);
        draft.archive();
    }

    @Transactional(readOnly = true)
    public List<MessageRecipient> inbox() {
        return recipients.findAllByRecipientUserIdAndArchivedFalseOrderByCreatedAtDesc(currentUser.require().userId());
    }

    @Transactional(readOnly = true)
    public List<Message> sent() {
        return messages.findAllByCreatedByUserIdOrderByCreatedAtDesc(currentUser.require().userId()).stream()
                .filter(m -> !m.isDraft() && m.getSentAt() != null).toList();
    }

    @Transactional(readOnly = true)
    public List<Message> drafts() {
        return messages.findAllByCreatedByUserIdOrderByCreatedAtDesc(currentUser.require().userId()).stream()
                .filter(Message::isDraft).toList();
    }

    /** Opens a message the user sent, received or keeps as a draft; a received one is marked read. */
    public Opened open(UUID id) {
        UUID me = currentUser.require().userId();
        Message message = messages.findById(id).orElseThrow(() -> new NotFoundException("Message", id));
        boolean mine = me.equals(message.getCreatedByUserId());
        var received = recipients.findByMessage_IdAndRecipientUserId(id, me);
        if (!mine && received.isEmpty()) {
            throw new NotFoundException("Message", id);
        }
        received.filter(r -> r.getReadAt() == null).ifPresent(r -> r.setReadAt(Instant.now()));
        List<Message> replies = new ArrayList<>();
        for (Message reply : messages.findAllByReplyTo_IdOrderByCreatedAt(id)) {
            boolean visible = !reply.isDraft() && (me.equals(reply.getCreatedByUserId())
                    || recipients.findByMessage_IdAndRecipientUserId(reply.getId(), me).isPresent());
            if (visible) {
                replies.add(reply);
            }
        }
        return new Opened(message, received.isPresent(), replies);
    }

    /** Who received a message the signed-in user sent, and when each one read it. */
    @Transactional(readOnly = true)
    public List<MessageRecipient> readers(UUID id) {
        UUID me = currentUser.require().userId();
        Message message = messages.findById(id).filter(m -> !m.isDraft() && me.equals(m.getCreatedByUserId()))
                .orElseThrow(() -> new NotFoundException("Message", id));
        return List.copyOf(message.getRecipients());
    }

    /** A download link for a file of a message the user sent or received. */
    @Transactional(readOnly = true)
    public String fileLink(UUID fileId) {
        UUID me = currentUser.require().userId();
        boolean allowed = messages.findAllWithFile(fileId).stream().anyMatch(m -> me.equals(m.getCreatedByUserId())
                || recipients.findByMessage_IdAndRecipientUserId(m.getId(), me).isPresent());
        if (!allowed) {
            throw new NotFoundException("StoredFile", fileId);
        }
        return files.link(fileId);
    }

    private void fill(Message message, MailData data, List<String> targets) {
        message.setSubject(data.subject() == null ? null : data.subject().trim());
        message.setBody(RichText.clean(data.body()));
        message.setTargets(targets);
        message.setAudience(Audience.ALL);
        message.setCategory(MessageCategory.OTHER);
        message.setSendPush(true);
        message.getAttachments().clear();
        if (data.fileIds() != null) {
            for (UUID fileId : data.fileIds().stream().distinct().toList()) {
                files.view(fileId);
                MessageAttachment attachment = new MessageAttachment();
                attachment.setMessage(message);
                attachment.setFileId(fileId);
                message.getAttachments().add(attachment);
            }
        }
    }

    private static void requireText(MailData data) {
        if (data.subject() == null || data.subject().isBlank()) {
            throw new BusinessRuleException("message.noSubject", "Indiquez l'objet du message.");
        }
        if (RichText.plain(data.body()).isBlank()) {
            throw new BusinessRuleException("message.noBody", "Écrivez le message.");
        }
    }

    private Message myDraft(UUID id) {
        UUID me = currentUser.require().userId();
        return messages.findById(id).filter(m -> m.isDraft() && me.equals(m.getCreatedByUserId()))
                .orElseThrow(() -> new NotFoundException("Message", id));
    }

    private Message receivedOrSent(UUID id, UUID me) {
        return messages.findById(id).filter(m -> !m.isDraft() && (me.equals(m.getCreatedByUserId())
                || recipients.findByMessage_IdAndRecipientUserId(id, me).isPresent()))
                .orElseThrow(() -> new NotFoundException("Message", id));
    }
}
