package tn.tekup.unitek.communication.service;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.communication.domain.News;
import tn.tekup.unitek.communication.domain.NewsAttachment;
import tn.tekup.unitek.communication.domain.NewsRepository;
import tn.tekup.unitek.communication.domain.NewsView;
import tn.tekup.unitek.communication.domain.NewsViewRepository;
import tn.tekup.unitek.communication.domain.NewsState;
import tn.tekup.unitek.communication.domain.NewsStatus;
import tn.tekup.unitek.communication.domain.NotificationType;
import tn.tekup.unitek.communication.service.RecipientDirectory.Catalogue;
import tn.tekup.unitek.communication.service.RecipientDirectory.Mode;
import tn.tekup.unitek.shared.domain.Audience;
import tn.tekup.unitek.shared.domain.PersonType;
import tn.tekup.unitek.shared.security.CurrentUser;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.security.Operation;
import tn.tekup.unitek.shared.security.Permissions;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/**
 * Actualités: written by the administration (to anyone) or by a teacher (to their classes), shown in the apps of
 * their recipients from the start date to the end date. Before it is "programmée", after it is "expirée": it leaves
 * the apps but is never deleted, and can be republished with new dates.
 */
@Service
@Transactional
public class NewsService {

    public record NewsData(String title, String body, List<String> targets, LocalDate startDate, LocalDate endDate,
            String videoUrl, String notificationText, boolean notifyRecipients, UUID coverImageFileId, List<UUID> fileIds) {
    }

    private static final Pattern YOUTUBE = Pattern.compile(
            "^https?://(www\\.|m\\.)?(youtube\\.com/(watch\\?v=|shorts/|embed/)|youtu\\.be/)[\\w-]{6,}.*$");

    private final NewsRepository news;
    private final NewsViewRepository views;
    private final RecipientDirectory directory;
    private final NotificationService notifications;
    private final CommunicationFiles files;
    private final CurrentUserProvider currentUser;
    private final Permissions permissions;

    public NewsService(NewsRepository news, NewsViewRepository views, RecipientDirectory directory, NotificationService notifications,
            CommunicationFiles files, CurrentUserProvider currentUser, Permissions permissions) {
        this.news = news;
        this.directory = directory;
        this.notifications = notifications;
        this.files = files;
        this.currentUser = currentUser;
        this.permissions = permissions;
        this.views = views;
    }

    /** Saves a new actualité: kept as a draft, or published (online or programmée) when publish is true. */
    public News create(NewsData data, boolean publish) {
        requireAuthor();
        News item = new News();
        item.setStatus(NewsStatus.DRAFT);
        fill(item, data);
        item = news.save(item);
        return publish ? publish(item) : item;
    }

    /** Changes an actualité that is not expired; publishing a draft makes it go online on its start date. */
    public News update(UUID id, NewsData data, boolean publish) {
        News item = editable(id);
        if (item.stateOn(today()) == NewsState.EXPIRED) {
            throw new BusinessRuleException("news.expired", "Cette actualité est expirée : republiez-la avec de nouvelles dates.");
        }
        fill(item, data);
        if (item.getStatus() == NewsStatus.PUBLISHED) {
            return checked(item);
        }
        return publish ? publish(item) : item;
    }

    /** Notifies the recipients now, for an online actualité not notified yet. */
    public News notifyNow(UUID id) {
        News item = editable(id);
        if (item.stateOn(today()) != NewsState.LIVE || item.getNotifiedAt() != null) {
            throw new BusinessRuleException("news.notNotifiable", "Seule une actualité en ligne et pas encore notifiée peut l'être.");
        }
        sendNotification(item, directory.catalogue(currentUser.require()), false);
        return item;
    }

    /** A new actualité with the same content and recipients and new dates; the expired one stays in the history. */
    public News republish(UUID id, LocalDate startDate, LocalDate endDate, boolean notifyRecipients) {
        News old = editable(id);
        if (old.stateOn(today()) != NewsState.EXPIRED) {
            throw new BusinessRuleException("news.notExpired", "Seule une actualité expirée peut être republiée.");
        }
        News copy = new News();
        copy.setTitle(old.getTitle());
        copy.setBody(old.getBody());
        copy.setTargets(old.getTargets());
        copy.setCoverImageFileId(old.getCoverImageFileId());
        copy.setVideoUrl(old.getVideoUrl());
        copy.setNotificationText(old.getNotificationText());
        copy.setNotify(notifyRecipients);
        copy.setStartDate(startDate);
        copy.setEndDate(endDate);
        copy.setAudience(Audience.ALL);
        copy.setStatus(NewsStatus.DRAFT);
        old.getAttachments().forEach(a -> attach(copy, a.getFileId()));
        News saved = news.save(copy);
        old.setRepublishedAsId(saved.getId());
        return publish(saved);
    }

    /** One actualité, for its author or the administration. */
    @Transactional(readOnly = true)
    public News find(UUID id) {
        return editable(id);
    }

    /** Every actualité of the establishment (back-office). */
    @Transactional(readOnly = true)
    public List<News> all() {
        return news.findAllByOrderByCreatedAtDesc();
    }

    /** The actualités the signed-in user wrote. */
    @Transactional(readOnly = true)
    public List<News> mine() {
        return news.findAllByCreatedByUserIdOrderByCreatedAtDesc(currentUser.require().userId());
    }

    /** The expired ones: all of them for the administration, their own for a teacher. */
    @Transactional(readOnly = true)
    public List<News> history() {
        List<News> source = currentUser.require().is(PersonType.TEACHER) ? mine() : all();
        LocalDate today = today();
        return source.stream().filter(n -> n.stateOn(today) == NewsState.EXPIRED)
                .sorted((a, b) -> b.getEndDate().compareTo(a.getEndDate())).toList();
    }

    /** What the signed-in user sees in their app: online actualités they are among the recipients of. */
    public List<News> feed() {
        CurrentUser me = currentUser.require();
        LocalDate today = today();
        List<News> live = news.findAllByStatus(NewsStatus.PUBLISHED).stream()
                .filter(n -> n.stateOn(today) == NewsState.LIVE).toList();
        // The full catalogue (every class and person of the year) is slow to build: only when it is needed.
        Catalogue catalogue = null;
        if (live.stream().anyMatch(n -> n.isNotify() && n.getNotifiedAt() == null)) {
            catalogue = directory.catalogue(me);
            notifyDue(catalogue);
        }
        java.util.function.Predicate<List<String>> reachesMe;
        if (me.is(PersonType.STUDENT)) {
            java.util.Set<String> mine = directory.targetsReachingStudent(me.personId());
            reachesMe = targets -> targets.stream().anyMatch(mine::contains);
        } else {
            Catalogue all = catalogue != null ? catalogue : directory.catalogue(me);
            String myKey = all.myKey();
            reachesMe = targets -> all.reaches(targets, myKey);
        }
        return live.stream()
                .filter(n -> me.userId().equals(n.getCreatedByUserId()) || reachesMe.test(n.getTargets()))
                .sorted((a, b) -> b.getStartDate().compareTo(a.getStartDate())).toList();
    }

    /**
     * Notifies the programmée actualités whose day has come. Called when actualités are listed, as there is no
     * background job per establishment.
     */
    public void notifyDue(Catalogue catalogue) {
        LocalDate today = today();
        for (News n : news.findAllByStatus(NewsStatus.PUBLISHED)) {
            if (n.isNotify() && n.getNotifiedAt() == null && n.stateOn(today) == NewsState.LIVE) {
                sendNotification(n, catalogue, true);
            }
        }
    }

    /** The signed-in user opened an actualité of their app: kept once, the first time. */
    @Transactional
    public void markSeen(UUID id) {
        CurrentUser me = currentUser.require();
        News item = news.findById(id).orElseThrow(() -> new NotFoundException("News", id));
        boolean reached = reaches(me, item.getTargets());
        if (reached && !views.existsByNewsIdAndUserId(id, me.userId())) {
            views.save(new NewsView(id, me.userId(), Instant.now()));
        }
    }

    /** Whether these targets reach the signed-in user (a student's own targets are read without the catalogue). */
    private boolean reaches(CurrentUser me, List<String> targets) {
        if (me.is(PersonType.STUDENT)) {
            java.util.Set<String> mine = directory.targetsReachingStudent(me.personId());
            return targets.stream().anyMatch(mine::contains);
        }
        Catalogue catalogue = directory.catalogue(me);
        return catalogue.reaches(targets, catalogue.myKey());
    }

    /** Who opened an actualité: for its author, or whoever may read the actualités of the establishment. */
    @Transactional(readOnly = true)
    public List<NewsView> views(UUID id) {
        News item = news.findById(id).orElseThrow(() -> new NotFoundException("News", id));
        CurrentUser me = currentUser.require();
        boolean author = me.userId().equals(item.getCreatedByUserId());
        boolean manager = !me.is(PersonType.TEACHER) && !me.is(PersonType.STUDENT)
                && permissions.can("News", Operation.READ);
        if (!author && !manager) {
            throw new NotFoundException("News", id);
        }
        return views.findByNewsId(id);
    }

    public News get(UUID id) {
        return news.findById(id).orElseThrow(() -> new NotFoundException("News", id));
    }

    public Catalogue catalogue() {
        return directory.catalogue(currentUser.require());
    }

    /** A download link for a file of an actualité the user wrote, may manage, or sees in their app. */
    public String fileLink(UUID fileId) {
        UUID me = currentUser.require().userId();
        List<News> withFile = news.findAllWithFile(fileId);
        boolean allowed = !withFile.isEmpty() && (permissions.can("News", Operation.READ)
                || withFile.stream().anyMatch(n -> me.equals(n.getCreatedByUserId()))
                || feed().stream().anyMatch(withFile::contains));
        if (!allowed) {
            throw new NotFoundException("StoredFile", fileId);
        }
        return files.link(fileId);
    }

    private News publish(News item) {
        checked(item);
        item.setStatus(NewsStatus.PUBLISHED);
        item.setPublishedAt(Instant.now());
        item.setPublishedByUserId(currentUser.require().userId());
        if (item.isNotify() && item.stateOn(today()) == NewsState.LIVE) {
            sendNotification(item, directory.catalogue(currentUser.require()), false);
        }
        return item;
    }

    /** A published actualité must have a subject, recipients this author may choose, and a valid period. */
    private News checked(News item) {
        if (item.getStartDate() == null || item.getEndDate() == null) {
            throw new BusinessRuleException("news.noPeriod", "Choisissez la période d'affichage.");
        }
        if (item.getEndDate().isBefore(item.getStartDate())) {
            throw new BusinessRuleException("news.badPeriod", "La date de fin est avant la date de début.");
        }
        if (item.getEndDate().isBefore(today())) {
            throw new BusinessRuleException("news.pastPeriod", "La date de fin est déjà passée.");
        }
        directory.catalogue(currentUser.require()).check(item.getTargets(), Mode.NEWS);
        return item;
    }

    /** Notifies its recipients; the signed-in user too only when it is not them who publishes (includeMe). */
    private void sendNotification(News item, Catalogue catalogue, boolean includeMe) {
        String text = item.getNotificationText();
        if (text == null || text.isBlank()) {
            String body = RichText.plain(item.getBody());
            text = body.length() > 120 ? body.substring(0, 120) + "…" : body;
        }
        item.setNotifiedAt(Instant.now());
        notifications.notifyUsers(catalogue.userIds(item.getTargets(), includeMe), NotificationType.NEWS,
                item.getTitle(), text.isBlank() ? "Nouvelle actualité" : text, "News", item.getId(), "/actualites");
    }

    private void fill(News item, NewsData data) {
        if (data.title() == null || data.title().isBlank()) {
            throw new BusinessRuleException("news.noTitle", "Indiquez le sujet de l'actualité.");
        }
        String video = data.videoUrl() == null || data.videoUrl().isBlank() ? null : data.videoUrl().trim();
        if (video != null && !YOUTUBE.matcher(video).matches()) {
            throw new BusinessRuleException("news.badVideo", "Ce lien n'est pas un lien YouTube.");
        }
        List<String> targets = data.targets() == null || data.targets().isEmpty() ? List.of()
                : directory.catalogue(currentUser.require()).check(data.targets(), Mode.NEWS);
        item.setTitle(data.title().trim());
        item.setBody(RichText.clean(data.body()));
        item.setTargets(targets);
        item.setAudience(Audience.ALL);
        item.setStartDate(data.startDate());
        item.setEndDate(data.endDate());
        item.setVideoUrl(video);
        String notification = data.notificationText();
        item.setNotificationText(notification == null || notification.isBlank() ? null
                : notification.strip().substring(0, Math.min(140, notification.strip().length())));
        item.setNotify(data.notifyRecipients());
        if (data.coverImageFileId() != null) {
            files.view(data.coverImageFileId());
        }
        item.setCoverImageFileId(data.coverImageFileId());
        item.getAttachments().clear();
        if (data.fileIds() != null) {
            for (UUID fileId : data.fileIds().stream().distinct().toList()) {
                files.view(fileId);
                attach(item, fileId);
            }
        }
    }

    private static void attach(News item, UUID fileId) {
        NewsAttachment attachment = new NewsAttachment();
        attachment.setNews(item);
        attachment.setFileId(fileId);
        item.getAttachments().add(attachment);
    }

    /** Students publish nothing; staff need the right to create actualités; teachers write for their classes. */
    private void requireAuthor() {
        CurrentUser me = currentUser.require();
        if (me.is(PersonType.STUDENT) || me.is(PersonType.GUARDIAN)
                || (!me.is(PersonType.TEACHER) && !permissions.can("News", Operation.CREATE))) {
            throw new BusinessRuleException("news.notAllowed", "Vous ne pouvez pas publier d'actualité.");
        }
    }

    /** Its author, or the administration when allowed to change actualités. */
    private News editable(UUID id) {
        News item = news.findById(id).orElseThrow(() -> new NotFoundException("News", id));
        CurrentUser me = currentUser.require();
        boolean author = me.userId().equals(item.getCreatedByUserId());
        boolean manager = !me.is(PersonType.TEACHER) && !me.is(PersonType.STUDENT)
                && permissions.can("News", Operation.WRITE);
        if (!author && !manager) {
            throw new NotFoundException("News", id);
        }
        return item;
    }

    private static LocalDate today() {
        return LocalDate.now();
    }
}
