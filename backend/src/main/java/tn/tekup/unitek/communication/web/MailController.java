package tn.tekup.unitek.communication.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import tn.tekup.unitek.communication.service.CommunicationFiles;
import tn.tekup.unitek.communication.service.CommunicationFiles.FileView;
import tn.tekup.unitek.communication.service.MailService;
import tn.tekup.unitek.communication.service.MailService.MailData;
import tn.tekup.unitek.communication.service.RecipientDirectory;
import tn.tekup.unitek.communication.service.RecipientDirectory.Catalogue;
import tn.tekup.unitek.communication.service.RecipientDirectory.Mode;
import tn.tekup.unitek.communication.service.RecipientDirectory.Picker;
import tn.tekup.unitek.communication.web.MailDtos.LinkDto;
import tn.tekup.unitek.communication.web.MailDtos.MailDto;
import tn.tekup.unitek.communication.web.MailDtos.MailItemDto;
import tn.tekup.unitek.communication.web.MailDtos.ReadersDto;
import tn.tekup.unitek.shared.security.CurrentUserProvider;

/** The messagerie of the signed-in user (administration, teacher or student): boxes, writing, reading, files. */
@Tag(name = "Portal - Messagerie", description = "Messages with recipients, attachments, drafts and replies")
@RestController
@RequestMapping("/api/me")
class MailController {

    record MailRequest(@Size(max = 255) String subject, String body, List<String> targets, List<UUID> fileIds,
            UUID replyToId, UUID draftId) {
        MailData data() {
            return new MailData(subject, body, targets, fileIds, replyToId);
        }
    }

    private final MailService mail;
    private final RecipientDirectory directory;
    private final CommunicationFiles files;
    private final MailViews views;
    private final CurrentUserProvider currentUser;

    MailController(MailService mail, RecipientDirectory directory, CommunicationFiles files, MailViews views,
            CurrentUserProvider currentUser) {
        this.mail = mail;
        this.directory = directory;
        this.files = files;
        this.views = views;
        this.currentUser = currentUser;
    }

    /** Who the signed-in user may choose, for a message ("message"), an actualité ("news") or a meeting ("meeting"). */
    @GetMapping("/recipients")
    Picker recipients(@RequestParam(defaultValue = "message") String mode) {
        Mode chosen = "news".equals(mode) ? Mode.NEWS : "meeting".equals(mode) ? Mode.MEETING : Mode.MESSAGE;
        return directory.catalogue(currentUser.require()).picker(chosen);
    }

    record ReachRequest(List<String> targets) {
    }

    /** How many different people the targets reach (each counted once), by kind, and how many were counted twice. */
    record ReachDto(int total, int staff, int teachers, int students, int duplicates) {
    }

    @PostMapping("/recipients/count")
    ReachDto count(@RequestBody ReachRequest r) {
        Catalogue catalogue = directory.catalogue(currentUser.require());
        List<String> keys = r.targets() == null ? List.of() : r.targets();
        var people = catalogue.members(keys);
        int sum = keys.stream().mapToInt(k -> catalogue.members(k).size()).sum();
        return new ReachDto(people.size(), (int) people.stream().filter(k -> k.startsWith("staff:")).count(),
                (int) people.stream().filter(k -> k.startsWith("ens:")).count(),
                (int) people.stream().filter(k -> k.startsWith("etu:")).count(), sum - people.size());
    }

    /** One box: "in" (received), "sent" or "drafts", newest first. */
    @GetMapping("/mail")
    @Transactional(readOnly = true)
    List<MailItemDto> box(@RequestParam(defaultValue = "in") String box) {
        if ("in".equals(box)) {
            return mail.inbox().stream().map(views::received).toList();
        }
        Catalogue catalogue = directory.catalogue(currentUser.require());
        return ("drafts".equals(box) ? mail.drafts() : mail.sent()).stream()
                .map(m -> views.sent(m, catalogue, "drafts".equals(box) ? "drafts" : "sent")).toList();
    }

    /** Opens a message (a received one is marked read). */
    @GetMapping("/mail/{id}")
    @Transactional
    MailDto open(@PathVariable UUID id) {
        var opened = mail.open(id);
        return views.opened(opened, directory.catalogue(currentUser.require()), currentUser.require().userId());
    }

    /** Who received a message the signed-in user sent, and when each one read it. */
    @GetMapping("/mail/{id}/readers")
    @Transactional(readOnly = true)
    ReadersDto readers(@PathVariable UUID id) {
        var recipients = mail.readers(id);
        Map<UUID, Instant> readAt = new HashMap<>();
        recipients.stream().filter(r -> r.getReadAt() != null)
                .forEach(r -> readAt.put(r.getRecipientUserId(), r.getReadAt()));
        return views.readers(readAt, recipients.stream().map(r -> r.getRecipientUserId()).toList(),
                directory.catalogue(currentUser.require()));
    }

    @PostMapping("/mail")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    MailItemDto send(@RequestBody MailRequest r) {
        var message = mail.send(r.data(), r.draftId());
        return views.sent(message, directory.catalogue(currentUser.require()), "sent");
    }

    @PostMapping("/mail/drafts")
    @Transactional
    MailItemDto saveDraft(@RequestBody MailRequest r) {
        var message = mail.saveDraft(r.data(), r.draftId());
        return views.sent(message, directory.catalogue(currentUser.require()), "drafts");
    }

    @DeleteMapping("/mail/drafts/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteDraft(@PathVariable UUID id) {
        mail.deleteDraft(id);
    }

    /** Uploads a file to join to a message or an actualité (images, videos, documents; 50 MB at most). */
    @PostMapping(value = "/mail/files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    FileView upload(@RequestParam MultipartFile file) {
        return files.upload(file);
    }

    @GetMapping("/mail/files/{fileId}")
    LinkDto file(@PathVariable UUID fileId) {
        return new LinkDto(mail.fileLink(fileId));
    }
}
