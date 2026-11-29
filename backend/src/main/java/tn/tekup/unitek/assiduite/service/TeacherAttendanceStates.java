package tn.tekup.unitek.assiduite.service;

import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.assiduite.domain.TeacherAttendance;
import tn.tekup.unitek.assiduite.domain.TeacherAttendanceRepository;
import tn.tekup.unitek.shared.archive.StateAction;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/** Takes back the validation of a teacher's hours. */
@Component
class TeacherAttendanceStates implements StateAction {

    private final TeacherAttendanceRepository hours;

    TeacherAttendanceStates(TeacherAttendanceRepository hours) {
        this.hours = hours;
    }

    @Override
    public String type() {
        return "TeacherAttendance";
    }

    @Override
    public Set<String> actions() {
        return Set.of("UNVALIDATE");
    }

    @Override
    public void apply(UUID id, String action) {
        TeacherAttendance found = hours.findById(id).orElseThrow(() -> new NotFoundException("TeacherAttendance", id));
        if (!found.isValidated()) {
            throw new BusinessRuleException("teacherHours.notValidated", "These hours are not validated.");
        }
        found.setValidated(false);
        found.setValidatedAt(null);
        found.setValidatedByUserId(null);
    }
}
