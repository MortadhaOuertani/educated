package tn.tekup.unitek.examens.service;

import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.shared.archive.StateAction;

/** Takes a published calendar back, to change its exams. */
@Component
class ExamSessionStates implements StateAction {

    private final ExamService exams;

    ExamSessionStates(ExamService exams) {
        this.exams = exams;
    }

    @Override
    public String type() {
        return "ExamSession";
    }

    @Override
    public Set<String> actions() {
        return Set.of("UNPUBLISH");
    }

    @Override
    public void apply(UUID id, String action) {
        exams.unpublish(id);
    }
}
