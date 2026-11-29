package tn.tekup.unitek.examens.service;

import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.shared.archive.StateAction;

/** Hides published grades from the students again, and unlocks a confirmed grid for correction. */
@Component
class GradeGridStates implements StateAction {

    private final GradeService grades;

    GradeGridStates(GradeService grades) {
        this.grades = grades;
    }

    @Override
    public String type() {
        return "GradeGrid";
    }

    @Override
    public Set<String> actions() {
        return Set.of("UNPUBLISH", "REOPEN");
    }

    @Override
    public void apply(UUID id, String action) {
        if (action.equals("UNPUBLISH")) {
            grades.unpublish(id);
        } else {
            grades.reopen(id);
        }
    }
}
