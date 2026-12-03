package tn.tekup.unitek.communication.web;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.communication.domain.Message;
import tn.tekup.unitek.communication.domain.MessageAttachment;
import tn.tekup.unitek.communication.domain.MessageRecipient;
import tn.tekup.unitek.communication.domain.News;
import tn.tekup.unitek.communication.domain.NewsAttachment;
import tn.tekup.unitek.communication.domain.NewsRepository;
import tn.tekup.unitek.communication.service.CommunicationFiles;
import tn.tekup.unitek.communication.service.CommunicationFiles.FileView;
import tn.tekup.unitek.communication.service.ContactService;
import tn.tekup.unitek.communication.service.MailService.Opened;
import tn.tekup.unitek.communication.service.RecipientDirectory;
import tn.tekup.unitek.communication.service.RecipientDirectory.Catalogue;
import tn.tekup.unitek.communication.service.RecipientDirectory.Person;
import tn.tekup.unitek.communication.web.MailDtos.MailDto;
import tn.tekup.unitek.communication.web.MailDtos.MailItemDto;
import tn.tekup.unitek.communication.web.MailDtos.NewsDto;
import tn.tekup.unitek.communication.web.MailDtos.ReplyDto;
import tn.tekup.unitek.communication.web.MailDtos.TargetDto;

/** Turns messages and actualités into what the portals show, with names, roles and recipients spelled out. */
@Component
class MailViews {

    private final ContactService contacts;
    private final RecipientDirectory directory;
    private final CommunicationFiles files;
    private final NewsRepository news;

    MailViews(ContactService contacts, RecipientDirectory directory, CommunicationFiles files, NewsRepository news) {
        this.contacts = contacts;
        this.directory = directory;
        this.files = files;
        this.news = news;
    }

    MailItemDto received(MessageRecipient r) {
        Message m = r.getMessage();
        return new MailItemDto(m.getId(), "in", m.getSubject(), snippet(m.getBody()), contacts.nameOf(m.getCreatedByUserId()),
                directory.roleOf(m.getCreatedByUserId()), m.getSentAt(), r.getReadAt() == null, m.getAttachments().size(),
                m.getRecipients().size());
    }

    MailItemDto sent(Message m, Catalogue catalogue, String box) {
        List<String> targets = m.getTargets();
        String who = targets.isEmpty() ? "Aucun destinataire"
                : "À : " + targets.stream().map(catalogue::label).collect(Collectors.joining(", "));
        String role = targets.isEmpty() ? "adm" : catalogue.role(targets.getFirst());
        return new MailItemDto(m.getId(), box, m.getSubject(), snippet(m.getBody()), who, role,
                m.getSentAt() != null ? m.getSentAt() : m.getUpdatedAt() != null ? m.getUpdatedAt() : m.getCreatedAt(),
                false, m.getAttachments().size(), m.getRecipients().size());
    }

    MailDto opened(Opened opened, Catalogue catalogue, UUID me) {
        Message m = opened.message();
        UUID from = m.getCreatedByUserId();
        Person sender = catalogue.person(catalogue.keyOf(from));
        List<ReplyDto> replies = opened.replies().stream().map(r -> new ReplyDto(r.getId(),
                contacts.nameOf(r.getCreatedByUserId()), me.equals(r.getCreatedByUserId()), r.getBody(), r.getSentAt(),
                attachments(r.getAttachments()))).toList();
        return new MailDto(m.getId(), m.getSubject(), m.getBody(), contacts.nameOf(from), directory.roleOf(from),
                sender == null ? "Administration" : sender.detail(), m.getSentAt(), m.isDraft(), opened.received(),
                opened.received() && !me.equals(from), targets(m.getTargets(), catalogue),
                attachments(m.getAttachments()), replies, m.getReplyTo() == null ? null : m.getReplyTo().getId());
    }

    NewsDto news(News n, Catalogue catalogue, UUID me, LocalDate today) {
        UUID author = n.getCreatedByUserId();
        FileView attachment = n.getAttachments().stream().findFirst().map(NewsAttachment::getFileId).map(files::view)
                .orElse(null);
        News next = n.getRepublishedAsId() == null ? null : news.findById(n.getRepublishedAsId()).orElse(null);
        return new NewsDto(n.getId(), n.getRecordNumber(), n.getTitle(), n.getBody(), n.getStatus().name(),
                n.stateOn(today).name(), n.getStartDate(), n.getEndDate(), n.getPublishedAt(), n.getNotifiedAt(),
                n.isNotify(), n.getNotificationText(), n.getVideoUrl(), n.getCoverImageFileId(),
                n.getCoverImageFileId() == null ? null : files.link(n.getCoverImageFileId()), attachment,
                targets(n.getTargets(), catalogue), catalogue.members(n.getTargets()).size(),
                author == null ? "Administration" : contacts.nameOf(author),
                author == null ? "adm" : directory.roleOf(author), me.equals(author), n.getRepublishedAsId(),
                next == null ? null : next.getStartDate(), next == null ? null : next.getEndDate());
    }

    List<TargetDto> targets(List<String> keys, Catalogue catalogue) {
        return keys.stream().map(key -> {
            Person p = catalogue.person(key);
            // "ens:mine" means the sender's own teachers: only the student who sent it can count them.
            int members = catalogue.members(key).size();
            String meta = p != null ? p.detail() : members == 0 && "ens:mine".equals(key) ? "" : people(members);
            return new TargetDto(key, catalogue.label(key), meta, catalogue.role(key));
        }).toList();
    }

    private List<FileView> attachments(List<MessageAttachment> list) {
        return list.stream().map(MessageAttachment::getFileId).map(files::view).toList();
    }

    static String people(int n) {
        return n + (n > 1 ? " personnes" : " personne");
    }

    private static String snippet(String body) {
        if (body == null) {
            return "";
        }
        String flat = body.replaceAll("\\s+", " ").strip();
        return flat.length() > 140 ? flat.substring(0, 140) + "…" : flat;
    }
}
