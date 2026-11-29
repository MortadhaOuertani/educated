package tn.tekup.unitek.vieetablissement.service;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.shared.archive.StateAction;
import tn.tekup.unitek.shared.web.NotFoundException;
import tn.tekup.unitek.vieetablissement.domain.SurveyRepository;

/** Closes a survey to new answers, and reopens it. */
@Component
class SurveyStates implements StateAction {

    private final SurveyRepository surveys;

    SurveyStates(SurveyRepository surveys) {
        this.surveys = surveys;
    }

    @Override
    public String type() {
        return "Survey";
    }

    @Override
    public Set<String> actions() {
        return Set.of("CLOSE", "REOPEN");
    }

    @Override
    public void apply(UUID id, String action) {
        surveys.findById(id).orElseThrow(() -> new NotFoundException("Survey", id))
                .setClosesAt(action.equals("CLOSE") ? Instant.now() : null);
    }
}
