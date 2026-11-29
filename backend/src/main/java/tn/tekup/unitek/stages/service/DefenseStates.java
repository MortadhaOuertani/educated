package tn.tekup.unitek.stages.service;

import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.shared.archive.StateAction;

/** Hides a published defense grade again, to correct it. */
@Component
class DefenseStates implements StateAction {

    private final DefenseService defenses;

    DefenseStates(DefenseService defenses) {
        this.defenses = defenses;
    }

    @Override
    public String type() {
        return "Defense";
    }

    @Override
    public Set<String> actions() {
        return Set.of("UNPUBLISH");
    }

    @Override
    public void apply(UUID id, String action) {
        defenses.unpublish(id);
    }
}
