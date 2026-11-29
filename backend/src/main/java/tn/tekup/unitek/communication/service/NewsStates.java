package tn.tekup.unitek.communication.service;

import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.communication.domain.News;
import tn.tekup.unitek.communication.domain.NewsRepository;
import tn.tekup.unitek.communication.domain.NewsStatus;
import tn.tekup.unitek.shared.archive.StateAction;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/** Takes a published news back to draft. */
@Component
class NewsStates implements StateAction {

    private final NewsRepository news;

    NewsStates(NewsRepository news) {
        this.news = news;
    }

    @Override
    public String type() {
        return "News";
    }

    @Override
    public Set<String> actions() {
        return Set.of("UNPUBLISH");
    }

    @Override
    public void apply(UUID id, String action) {
        News item = news.findById(id).orElseThrow(() -> new NotFoundException("News", id));
        if (item.getStatus() != NewsStatus.PUBLISHED) {
            throw new BusinessRuleException("news.notPublished", "This news is not published.");
        }
        item.setStatus(NewsStatus.DRAFT);
        item.setPublishedAt(null);
    }
}
