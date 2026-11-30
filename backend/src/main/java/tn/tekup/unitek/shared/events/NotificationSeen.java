package tn.tekup.unitek.shared.events;

import java.util.UUID;

/**
 * Someone read a notification about this record (its targetType and targetId, as in the notification): a module
 * waiting for the person to see it can go on (a teacher reminded to approve his month, for example).
 */
public record NotificationSeen(String targetType, UUID targetId) {
}
