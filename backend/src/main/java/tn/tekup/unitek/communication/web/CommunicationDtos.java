package tn.tekup.unitek.communication.web;

import java.time.Instant;
import java.util.UUID;
import tn.tekup.unitek.communication.domain.ChatMessage;
import tn.tekup.unitek.communication.domain.Conversation;
import tn.tekup.unitek.communication.domain.Message;
import tn.tekup.unitek.communication.domain.MessageRecipient;
import tn.tekup.unitek.communication.domain.News;
import tn.tekup.unitek.communication.domain.Notification;
import tn.tekup.unitek.communication.domain.NotificationPreference;

/** JSON views of the communication module. */
final class CommunicationDtos {

    private CommunicationDtos() {
    }

    record NotificationDto(UUID id, Long recordNumber, String type, String title, String body, String targetType, UUID targetId,
            String link, Instant createdAt, Instant readAt) {
        static NotificationDto from(Notification n) {
            return new NotificationDto(n.getId(), n.getRecordNumber(), n.getNotificationType().name(), n.getTitle(), n.getBody(),
                    n.getTargetType(), n.getTargetId(), n.getLink(), n.getCreatedAt(), n.getReadAt());
        }
    }

    record UnreadDto(long count) {
    }

    record PreferenceDto(String type, boolean inApp, boolean push, boolean email, boolean sms) {
        static PreferenceDto from(NotificationPreference p) {
            return new PreferenceDto(p.getNotificationType().name(), p.isInApp(), p.isPush(), p.isEmail(), p.isSms());
        }
    }

    record SentMessageDto(UUID id, Long recordNumber, String subject, String body, String audience, String category, Instant sentAt,
            int recipients) {
        static SentMessageDto from(Message m) {
            return new SentMessageDto(m.getId(), m.getRecordNumber(), m.getSubject(), m.getBody(), m.getAudience().name(),
                    m.getCategory().name(), m.getSentAt(), m.getRecipients().size());
        }
    }

    record InboxDto(UUID id, Long recordNumber, UUID messageId, String subject, String body, String category, Instant sentAt,
            Instant readAt) {
        static InboxDto from(MessageRecipient r) {
            Message m = r.getMessage();
            return new InboxDto(r.getId(), r.getRecordNumber(), m.getId(), m.getSubject(), m.getBody(), m.getCategory().name(),
                    m.getSentAt(), r.getReadAt());
        }
    }

    record NewsDto(UUID id, Long recordNumber, String title, String body, String audience, String status, Instant publishedAt) {
        static NewsDto from(News n) {
            return new NewsDto(n.getId(), n.getRecordNumber(), n.getTitle(), n.getBody(), n.getAudience().name(), n.getStatus().name(),
                    n.getPublishedAt());
        }
    }

    /** {@code otherUserId} and {@code otherName}: the person the signed-in user talks to in a direct discussion. */
    record ConversationDto(UUID id, Long recordNumber, String title, String scope, Instant lastMessageAt, UUID otherUserId,
            String otherName) {
        static ConversationDto from(Conversation c, UUID me, java.util.function.Function<UUID, String> names) {
            UUID other = c.getParticipants().stream().map(p -> p.getUserId()).filter(id -> !id.equals(me))
                    .findFirst().orElse(null);
            return new ConversationDto(c.getId(), c.getRecordNumber(), c.getTitle(), c.getScope().name(), c.getLastMessageAt(), other,
                    other == null ? c.getTitle() : names.apply(other));
        }
    }

    record ContactDto(UUID userId, String name, String kind) {
    }

    record ChatMessageDto(UUID id, Long recordNumber, UUID senderUserId, String content, Instant sentAt) {
        static ChatMessageDto from(ChatMessage m) {
            return new ChatMessageDto(m.getId(), m.getRecordNumber(), m.getCreatedByUserId(), m.getContent(), m.getCreatedAt());
        }
    }
}
