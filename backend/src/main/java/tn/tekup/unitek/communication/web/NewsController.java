package tn.tekup.unitek.communication.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.communication.domain.News;
import tn.tekup.unitek.communication.service.NewsService;
import tn.tekup.unitek.communication.service.NewsService.NewsData;
import tn.tekup.unitek.communication.service.RecipientDirectory.Catalogue;
import tn.tekup.unitek.communication.web.MailDtos.LinkDto;
import tn.tekup.unitek.communication.web.MailDtos.NewsDto;
import tn.tekup.unitek.communication.web.MailDtos.ReadersDto;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.domain.PersonType;

/**
 * Actualités: the feed of the signed-in user, the ones they write (administration or teacher), and the whole list
 * and history for the back-office.
 */
@Tag(name = "Actualités", description = "News shown in the apps between two dates, to chosen recipients")
@RestController
class NewsController {

    record NewsRequest(@Size(max = 255) String title, String body, List<String> targets, LocalDate startDate,
            LocalDate endDate, @Size(max = 500) String videoUrl, @Size(max = 140) String notificationText,
            boolean notifyRecipients, UUID coverImageFileId, List<UUID> fileIds, boolean publish) {
        NewsData data() {
            return new NewsData(title, body, targets, startDate, endDate, videoUrl, notificationText, notifyRecipients,
                    coverImageFileId, fileIds);
        }
    }

    record RepublishRequest(@NotNull LocalDate startDate, @NotNull LocalDate endDate, boolean notifyRecipients) {
    }

    private final NewsService service;
    private final MailViews views;
    private final CurrentUserProvider currentUser;

    NewsController(NewsService service, MailViews views, CurrentUserProvider currentUser) {
        this.service = service;
        this.views = views;
        this.currentUser = currentUser;
    }

    /** What the signed-in user sees in their app now. */
    @GetMapping("/api/me/news")
    @Transactional
    List<NewsDto> feed() {
        // A student only reads: who else an actualité went to is not theirs to see, and slow to work out.
        if (currentUser.require().is(PersonType.STUDENT)) {
            return dtos(service.feed(), null);
        }
        return dtos(service.feed());
    }

    /** The actualités the signed-in user wrote. */
    @GetMapping("/api/me/actualites")
    @Transactional
    List<NewsDto> mine() {
        return dtos(service.mine());
    }

    /** Expired actualités: all of them for the administration, their own for a teacher. */
    @GetMapping("/api/me/actualites/historique")
    @Transactional(readOnly = true)
    List<NewsDto> history() {
        return dtos(service.history());
    }

    @GetMapping("/api/me/actualites/{id}")
    @Transactional(readOnly = true)
    NewsDto one(@PathVariable UUID id) {
        return dto(service.find(id));
    }

    @PostMapping("/api/me/actualites")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    NewsDto create(@RequestBody NewsRequest r) {
        return dto(service.create(r.data(), r.publish()));
    }

    @PutMapping("/api/me/actualites/{id}")
    @Transactional
    NewsDto update(@PathVariable UUID id, @RequestBody NewsRequest r) {
        return dto(service.update(id, r.data(), r.publish()));
    }

    @PostMapping("/api/me/actualites/{id}/notify")
    @Transactional
    NewsDto notifyNow(@PathVariable UUID id) {
        return dto(service.notifyNow(id));
    }

    @PostMapping("/api/me/actualites/{id}/republish")
    @Transactional
    NewsDto republish(@PathVariable UUID id, @RequestBody RepublishRequest r) {
        return dto(service.republish(id, r.startDate(), r.endDate(), r.notifyRecipients()));
    }

    /** The signed-in user opened this actualité in their app. */
    @PostMapping("/api/me/news/{id}/seen")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void seen(@PathVariable UUID id) {
        service.markSeen(id);
    }

    /** Who the actualité reaches, and when each one opened it. */
    @GetMapping("/api/me/actualites/{id}/readers")
    @Transactional(readOnly = true)
    ReadersDto readers(@PathVariable UUID id) {
        Map<UUID, Instant> seenAt = new HashMap<>();
        service.views(id).forEach(v -> seenAt.put(v.getUserId(), v.getViewedAt()));
        Catalogue catalogue = service.catalogue();
        News item = service.get(id);
        Set<UUID> reached = new LinkedHashSet<>(catalogue.userIds(item.getTargets(), true));
        reached.addAll(seenAt.keySet());
        reached.remove(item.getCreatedByUserId());
        return views.readers(seenAt, reached, catalogue);
    }

    @GetMapping("/api/me/news-files/{fileId}")
    @Transactional
    LinkDto file(@PathVariable UUID fileId) {
        return new LinkDto(service.fileLink(fileId));
    }

    /** Every actualité of the establishment, with its state today. */
    @GetMapping("/api/communication/news")
    @PreAuthorize("@perm.can('News', 'READ')")
    @Transactional
    List<NewsDto> all(@RequestParam(required = false) String state) {
        Catalogue catalogue = service.catalogue();
        service.notifyDue(catalogue);
        List<NewsDto> list = dtos(service.all(), catalogue);
        return state == null ? list : list.stream().filter(n -> n.state().equals(state)).toList();
    }

    private NewsDto dto(News n) {
        return views.news(n, service.catalogue(), currentUser.require().userId(), LocalDate.now());
    }

    private List<NewsDto> dtos(List<News> list) {
        return dtos(list, service.catalogue());
    }

    private List<NewsDto> dtos(List<News> list, Catalogue catalogue) {
        LocalDate today = LocalDate.now();
        return list.stream().map(n -> views.news(n, catalogue, currentUser.require().userId(), today)).toList();
    }
}
