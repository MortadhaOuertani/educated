package tn.tekup.unitek.communication.web;

import org.springframework.web.bind.annotation.DeleteMapping;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Sort;
import tn.tekup.unitek.shared.web.ListQuery;
import tn.tekup.unitek.communication.domain.MessageRepository;
import tn.tekup.unitek.communication.domain.NewsRepository;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.communication.domain.MessageCategory;
import tn.tekup.unitek.communication.service.MessageService;
import tn.tekup.unitek.communication.service.MessageService.MessageData;
import tn.tekup.unitek.communication.web.CommunicationDtos.NewsDto;
import tn.tekup.unitek.communication.web.CommunicationDtos.SentMessageDto;
import tn.tekup.unitek.shared.domain.Audience;

/** Back-office screens of the Communication module: messages to an audience and news. */
@Tag(name = "Communication", description = "Messages to audiences and news")
@RestController
@RequestMapping("/api/communication")
class CommunicationController {

    record MessageRequest(@NotBlank @Size(max = 255) String subject, String body, @NotNull Audience audience,
            MessageCategory category, UUID schoolClassId, boolean sendPush, boolean sendSms, boolean sendEmail) {
    }

    record NewsRequest(@NotBlank @Size(max = 255) String title, String body, @NotNull Audience audience) {
    }

    private final MessageService messages;

    private final NewsRepository newsRepository;
    private final MessageRepository messageRepository;
    private final CurrentUserProvider currentUser;

    private static final ListQuery.Shape NEWS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "title", "title", "audience", "audience", "status", "status",
                    "publishedAt", "publishedAt", "createdAt", "createdAt"),
            List.of("title", "body"), Sort.by(Sort.Direction.DESC, "createdAt"));
    private static final ListQuery.Shape MESSAGES = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "subject", "subject", "audience", "audience", "category", "category",
                    "sentAt", "sentAt", "createdAt", "createdAt", "createdByUserId", "createdByUserId"),
            List.of("subject", "body"), Sort.by(Sort.Direction.DESC, "createdAt"));

    CommunicationController(MessageService messages, NewsRepository newsRepository,
            MessageRepository messageRepository, CurrentUserProvider currentUser) {
        this.newsRepository = newsRepository;
        this.messageRepository = messageRepository;
        this.currentUser = currentUser;
        this.messages = messages;
    }

    @GetMapping("/messages")
    @PreAuthorize("@perm.can('Message', 'READ')")
    @Transactional(readOnly = true)
    Object sent(@RequestParam Map<String, String> params) {
        // Only the messages the signed-in person sent.
        return ListQuery.of(params).with("createdByUserId", currentUser.require().userId().toString())
                .answer(messageRepository, MESSAGES, SentMessageDto::from);
    }

    @DeleteMapping("/messages/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@perm.can('Message', 'DELETE')")
    void withdraw(@PathVariable UUID id) {
        messages.withdraw(id);
    }

    @PostMapping("/messages")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Message', 'CREATE')")
    @Transactional
    SentMessageDto send(@Valid @RequestBody MessageRequest r) {
        return SentMessageDto.from(messages.send(new MessageData(r.subject(), r.body(), r.audience(), r.category(),
                r.schoolClassId(), r.sendPush(), r.sendSms(), r.sendEmail())));
    }

    @GetMapping("/news")
    @PreAuthorize("@perm.can('News', 'READ')")
    Object news(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(newsRepository, NEWS, NewsDto::from);
    }

    @PostMapping("/news")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('News', 'CREATE')")
    NewsDto createNews(@Valid @RequestBody NewsRequest r) {
        return NewsDto.from(messages.createNews(r.title(), r.body(), r.audience()));
    }

    @PutMapping("/news/{id}")
    @PreAuthorize("@perm.can('News', 'WRITE')")
    @Transactional
    NewsDto updateNews(@PathVariable UUID id, @Valid @RequestBody NewsRequest r) {
        return NewsDto.from(messages.updateNews(id, r.title(), r.body(), r.audience()));
    }

    @PostMapping("/news/{id}/publish")
    @PreAuthorize("@perm.can('News', 'WRITE')")
    @Transactional
    NewsDto publishNews(@PathVariable UUID id) {
        return NewsDto.from(messages.publishNews(id));
    }
}
