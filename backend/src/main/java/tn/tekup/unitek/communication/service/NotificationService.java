package tn.tekup.unitek.communication.service;

import java.time.Instant;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.shared.events.NotificationSeen;
import tn.tekup.unitek.administration.api.AccountDirectory;
import tn.tekup.unitek.communication.domain.Notification;
import tn.tekup.unitek.communication.domain.NotificationPreference;
import tn.tekup.unitek.communication.domain.NotificationPreferenceRepository;
import tn.tekup.unitek.communication.domain.NotificationRepository;
import tn.tekup.unitek.communication.domain.NotificationType;
import tn.tekup.unitek.shared.domain.PersonType;
import tn.tekup.unitek.shared.web.NotFoundException;

/** The notification bell: one row per recipient, unless they switched that kind of notification off. */
@Service
@Transactional
public class NotificationService {

    private final NotificationRepository notifications;
    private final NotificationPreferenceRepository preferences;
    private final AccountDirectory accounts;
    private final LiveUpdates live;
    private final ApplicationEventPublisher events;

    public NotificationService(NotificationRepository notifications, NotificationPreferenceRepository preferences,
            AccountDirectory accounts, LiveUpdates live, ApplicationEventPublisher events) {
        this.notifications = notifications;
        this.preferences = preferences;
        this.accounts = accounts;
        this.live = live;
        this.events = events;
    }

    /** What the browser receives live for a new notification (same fields as the notifications list). */
    public record LiveNotification(UUID id, String type, String title, String body, String targetType, UUID targetId,
            String link, Instant createdAt) {
    }

    public int notifyUsers(Collection<UUID> userIds, NotificationType type, String title, String body,
            String targetType, UUID targetId) {
        return notifyUsers(userIds, type, title, body, targetType, targetId, null);
    }

    /** Notifies these accounts; {@code link} is the screen the notification opens in their app (or null). */
    public int notifyUsers(Collection<UUID> userIds, NotificationType type, String title, String body,
            String targetType, UUID targetId, String link) {
        int sent = 0;
        for (UUID userId : new LinkedHashSet<>(userIds)) {
            boolean wanted = preferences.findByUserIdAndNotificationType(userId, type)
                    .map(NotificationPreference::isInApp).orElse(true);
            if (!wanted) {
                continue;
            }
            Notification notification = new Notification();
            notification.setRecipientUserId(userId);
            notification.setNotificationType(type);
            notification.setTitle(title);
            notification.setBody(body);
            notification.setTargetType(targetType);
            notification.setTargetId(targetId);
            notification.setLink(link);
            Notification saved = notifications.save(notification);
            live.sendAfterCommit(List.of(userId), "notification", new LiveNotification(saved.getId(), type.name(),
                    title, body, targetType, targetId, link, Instant.now()));
            sent++;
        }
        return sent;
    }

    /** Notifies the accounts of the given students or teachers. */
    public int notifyPeople(PersonType type, Collection<UUID> personIds, NotificationType notificationType,
            String title, String body, String targetType, UUID targetId) {
        return notifyUsers(accounts.userIdsOf(type, personIds), notificationType, title, body, targetType, targetId);
    }

    /**
     * Same as {@link #notifyPeople}, in a transaction of its own. Event listeners use it: they run after the other
     * module's transaction has committed, so they cannot write in that transaction.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int notifyPeopleAfterCommit(PersonType type, Collection<UUID> personIds, NotificationType notificationType,
            String title, String body, String targetType, UUID targetId) {
        return notifyPeople(type, personIds, notificationType, title, body, targetType, targetId);
    }

    /** Same, with the screen the notification opens in their app. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int notifyPeopleAfterCommit(PersonType type, Collection<UUID> personIds, NotificationType notificationType,
            String title, String body, String targetType, UUID targetId, String link) {
        return notifyUsers(accounts.userIdsOf(type, personIds), notificationType, title, body, targetType, targetId,
                link);
    }

    /** Notifies these accounts (staff, for example) in a transaction of its own, for the event listeners. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int notifyUsersAfterCommit(Collection<UUID> userIds, NotificationType notificationType, String title,
            String body, String targetType, UUID targetId, String link) {
        return notifyUsers(userIds, notificationType, title, body, targetType, targetId, link);
    }

    @Transactional(readOnly = true)
    public List<Notification> latest(UUID userId) {
        return notifications.findAllByRecipientUserIdOrderByCreatedAtDesc(userId, PageRequest.of(0, 50));
    }

    @Transactional(readOnly = true)
    public long unreadCount(UUID userId) {
        return notifications.countByRecipientUserIdAndReadAtIsNull(userId);
    }

    public Notification markRead(UUID id, UUID userId) {
        Notification notification = notifications.findById(id)
                .filter(n -> n.getRecipientUserId().equals(userId))
                .orElseThrow(() -> new NotFoundException("Notification", id));
        if (notification.getReadAt() == null) {
            notification.setReadAt(Instant.now());
            seen(notification);
        }
        return notification;
    }

    public void markAllRead(UUID userId) {
        Instant now = Instant.now();
        notifications.findAllByRecipientUserIdAndReadAtIsNull(userId).forEach(n -> {
            n.setReadAt(now);
            seen(n);
        });
    }

    /** Tells the other modules that a notification about one of their records was read. */
    private void seen(Notification n) {
        if (n.getTargetType() != null && n.getTargetId() != null) {
            events.publishEvent(new NotificationSeen(n.getTargetType(), n.getTargetId()));
        }
    }

    @Transactional(readOnly = true)
    public List<NotificationPreference> preferencesOf(UUID userId) {
        return preferences.findAllByUserId(userId);
    }

    public NotificationPreference setPreference(UUID userId, NotificationType type, boolean inApp, boolean push,
            boolean email, boolean sms) {
        NotificationPreference preference = preferences.findByUserIdAndNotificationType(userId, type).orElseGet(() -> {
            NotificationPreference created = new NotificationPreference();
            created.setUserId(userId);
            created.setNotificationType(type);
            return created;
        });
        preference.setInApp(inApp);
        preference.setPush(push);
        preference.setEmail(email);
        preference.setSms(sms);
        return preferences.save(preference);
    }

    /** The announced object was withdrawn: nobody is told about it any more. */
    public void withdraw(String targetType, UUID targetId) {
        notifications.deleteAllByTargetTypeAndTargetId(targetType, targetId);
    }
}
