package tn.tekup.unitek.communication.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import tn.tekup.unitek.communication.domain.NotificationType;
import tn.tekup.unitek.communication.service.ChatService;
import tn.tekup.unitek.communication.service.MessageService;
import tn.tekup.unitek.communication.service.NotificationService;
import tn.tekup.unitek.communication.web.CommunicationDtos.ChatMessageDto;
import tn.tekup.unitek.communication.web.CommunicationDtos.ContactDto;
import tn.tekup.unitek.communication.web.CommunicationDtos.ConversationDto;
import tn.tekup.unitek.communication.service.ContactService;
import tn.tekup.unitek.communication.service.LiveUpdates;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.communication.web.CommunicationDtos.InboxDto;
import tn.tekup.unitek.communication.web.CommunicationDtos.NewsDto;
import tn.tekup.unitek.communication.web.CommunicationDtos.NotificationDto;
import tn.tekup.unitek.communication.web.CommunicationDtos.PreferenceDto;
import tn.tekup.unitek.communication.web.CommunicationDtos.UnreadDto;
import tn.tekup.unitek.shared.security.CurrentUserProvider;

/** What every signed-in user sees: notifications, received messages, news and discussions. */
@Tag(name = "Portal - My notifications & messages", description = "Notifications, messages, news and conversations of the signed-in user")
@RestController
@RequestMapping("/api/me")
class MyCommunicationController {

    record PreferenceRequest(@NotNull NotificationType type, boolean inApp, boolean push, boolean email, boolean sms) {
    }

    record NewConversationRequest(@NotNull UUID userId) {
    }

    record ChatRequest(@NotBlank String content) {
    }

    private final CurrentUserProvider currentUserProvider;
    private final NotificationService notifications;
    private final MessageService messages;
    private final ChatService chat;
    private final ContactService contacts;
    private final LiveUpdates liveUpdates;

    MyCommunicationController(CurrentUserProvider currentUserProvider, NotificationService notifications,
            MessageService messages, ChatService chat, ContactService contacts, LiveUpdates liveUpdates) {
        this.contacts = contacts;
        this.liveUpdates = liveUpdates;
        this.currentUserProvider = currentUserProvider;
        this.notifications = notifications;
        this.messages = messages;
        this.chat = chat;
    }

    @GetMapping("/notifications")
    List<NotificationDto> notifications() {
        return notifications.latest(me()).stream().map(NotificationDto::from).toList();
    }

    @GetMapping("/notifications/unread-count")
    UnreadDto unreadCount() {
        return new UnreadDto(notifications.unreadCount(me()));
    }

    @PostMapping("/notifications/{id}/read")
    NotificationDto markRead(@PathVariable UUID id) {
        return NotificationDto.from(notifications.markRead(id, me()));
    }

    @PostMapping("/notifications/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void markAllRead() {
        notifications.markAllRead(me());
    }

    @GetMapping("/notification-preferences")
    List<PreferenceDto> preferences() {
        return notifications.preferencesOf(me()).stream().map(PreferenceDto::from).toList();
    }

    @PutMapping("/notification-preferences")
    PreferenceDto setPreference(@Valid @RequestBody PreferenceRequest r) {
        return PreferenceDto.from(notifications.setPreference(me(), r.type(), r.inApp(), r.push(), r.email(), r.sms()));
    }

    @GetMapping("/messages")
    @Transactional(readOnly = true)
    List<InboxDto> inbox() {
        return messages.inbox(me()).stream().map(InboxDto::from).toList();
    }

    @PostMapping("/messages/{id}/read")
    @Transactional
    InboxDto markMessageRead(@PathVariable UUID id) {
        return InboxDto.from(messages.markRead(id, me()));
    }

    @GetMapping("/news")
    List<NewsDto> news() {
        return messages.newsFor(currentUserProvider.require()).stream().map(NewsDto::from).toList();
    }

    @GetMapping("/conversations")
    @Transactional(readOnly = true)
    List<ConversationDto> conversations() {
        UUID me = me();
        return chat.conversationsOf(me).stream().map(c -> ConversationDto.from(c, me, contacts::nameOf)).toList();
    }

    /** The people the signed-in user may start a discussion with. */
    @GetMapping("/contacts")
    List<ContactDto> contacts() {
        return contacts.contactsOf(currentUserProvider.require()).stream()
                .map(c -> new ContactDto(c.userId(), c.name(), c.kind())).toList();
    }

    @PostMapping("/conversations")
    @Transactional
    ConversationDto startConversation(@Valid @RequestBody NewConversationRequest r) {
        if (!contacts.mayWriteTo(currentUserProvider.require(), r.userId())) {
            throw new BusinessRuleException("chat.notAContact", "You cannot start a discussion with this person.");
        }
        return ConversationDto.from(chat.directConversation(me(), r.userId()), me(), contacts::nameOf);
    }

    @GetMapping("/conversations/{id}/messages")
    List<ChatMessageDto> conversationMessages(@PathVariable UUID id) {
        return chat.messages(id, me()).stream().map(ChatMessageDto::from).toList();
    }

    @PostMapping("/conversations/{id}/messages")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    ChatMessageDto sendChat(@PathVariable UUID id, @Valid @RequestBody ChatRequest r) {
        return ChatMessageDto.from(chat.send(id, me(), r.content()));
    }

    /**
     * The live connection of the signed-in user (Server-Sent Events): new notifications ("notification") and
     * discussion messages ("chat") arrive here as they happen, so the portals update without reloading.
     */
    @GetMapping(path = "/live", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    SseEmitter live() {
        return liveUpdates.connect(me());
    }

    private UUID me() {
        return currentUserProvider.require().userId();
    }
}
