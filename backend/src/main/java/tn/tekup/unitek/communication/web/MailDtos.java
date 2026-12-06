package tn.tekup.unitek.communication.web;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import tn.tekup.unitek.communication.service.CommunicationFiles.FileView;

/** JSON views of the messagerie and of the actualités. */
final class MailDtos {

    private MailDtos() {
    }

    /** A chosen recipient as shown: "2A-INFO-1 · 36 personnes", "Karim TRABELSI · Bases de données". */
    record TargetDto(String key, String label, String meta, String role) {
    }

    /** One line of a box: received (in), sent or draft. */
    record MailItemDto(UUID id, String box, String subject, String snippet, String who, String whoRole,
            Instant date, boolean unread, int attachments, int recipients, int read) {
    }

    /** One recipient of a message or an actualité, and when they read it (null: not yet). */
    record ReaderDto(String name, String detail, String role, Instant readAt) {
    }

    /** Who received it, how many read it, everyone with the time they read it (unread ones first). */
    record ReadersDto(int total, int read, List<ReaderDto> people) {
    }

    record ReplyDto(UUID id, String fromName, boolean mine, String body, Instant sentAt, List<FileView> attachments) {
    }

    record MailDto(UUID id, String subject, String body, String fromName, String fromRole, String fromDetail,
            Instant sentAt, boolean draft, boolean received, boolean canReply, List<TargetDto> to,
            List<FileView> attachments, List<ReplyDto> replies, UUID replyToId) {
    }

    record LinkDto(String url) {
    }

    /** An actualité: state is DRAFT, SCHEDULED, LIVE or EXPIRED on the day it is read. */
    record NewsDto(UUID id, Long recordNumber, String title, String body, String status, String state,
            LocalDate startDate, LocalDate endDate, Instant publishedAt, Instant notifiedAt, boolean notifyRecipients,
            String notificationText, String videoUrl, UUID coverImageFileId, String coverUrl, List<FileView> attachments,
            List<TargetDto> targets, int reach, String authorName, String authorRole, boolean mine,
            UUID republishedAsId, LocalDate republishedFrom, LocalDate republishedTo, int views) {
    }
}
