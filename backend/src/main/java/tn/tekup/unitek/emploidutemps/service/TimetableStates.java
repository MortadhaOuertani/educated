package tn.tekup.unitek.emploidutemps.service;

import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.shared.archive.StateAction;

/** Takes a published timetable back to draft. */
@Component
class TimetableStates implements StateAction {

    private final TimetableService timetables;

    TimetableStates(TimetableService timetables) {
        this.timetables = timetables;
    }

    @Override
    public String type() {
        return "Timetable";
    }

    @Override
    public Set<String> actions() {
        return Set.of("UNPUBLISH");
    }

    @Override
    public void apply(UUID id, String action) {
        timetables.unpublish(id);
    }
}
