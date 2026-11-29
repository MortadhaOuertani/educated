package tn.tekup.unitek.examens.service;

import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.shared.archive.StateAction;

/** Publishes one report card, or takes it back. */
@Component
class ReportCardStates implements StateAction {

    private final ReportCardService reportCards;

    ReportCardStates(ReportCardService reportCards) {
        this.reportCards = reportCards;
    }

    @Override
    public String type() {
        return "ReportCard";
    }

    @Override
    public Set<String> actions() {
        return Set.of("PUBLISH", "UNPUBLISH");
    }

    @Override
    public void apply(UUID id, String action) {
        reportCards.setPublished(id, action.equals("PUBLISH"));
    }
}
