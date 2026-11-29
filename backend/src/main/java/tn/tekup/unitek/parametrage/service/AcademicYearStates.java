package tn.tekup.unitek.parametrage.service;

import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.parametrage.domain.AcademicYear;
import tn.tekup.unitek.parametrage.domain.AcademicYearStatus;
import tn.tekup.unitek.shared.archive.StateAction;
import tn.tekup.unitek.shared.web.BusinessRuleException;

/** Closes an academic year (not the current one) and reopens it. */
@Component
class AcademicYearStates implements StateAction {

    private final AcademicYearService years;

    AcademicYearStates(AcademicYearService years) {
        this.years = years;
    }

    @Override
    public String type() {
        return "AcademicYear";
    }

    @Override
    public Set<String> actions() {
        return Set.of("CLOSE", "REOPEN");
    }

    @Override
    public void apply(UUID id, String action) {
        AcademicYear year = years.get(id);
        if (action.equals("CLOSE")) {
            if (year.isCurrent()) {
                throw new BusinessRuleException("academicYear.current", "The current academic year cannot be closed.");
            }
            year.setStatus(AcademicYearStatus.CLOSED);
        } else {
            if (year.getStatus() != AcademicYearStatus.CLOSED) {
                throw new BusinessRuleException("academicYear.notClosed", "Only a closed academic year can be reopened.");
            }
            year.setStatus(AcademicYearStatus.OPEN);
        }
    }
}
