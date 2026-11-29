package tn.tekup.unitek.parametrage.service;

import org.springframework.stereotype.Component;
import tn.tekup.unitek.parametrage.domain.AcademicYear;
import tn.tekup.unitek.shared.archive.ArchiveGuard;
import tn.tekup.unitek.shared.web.BusinessRuleException;

/** The current academic year cannot be deleted: open another one first. */
@Component
class AcademicYearArchiveGuard implements ArchiveGuard {

    @Override
    public String type() {
        return "AcademicYear";
    }

    @Override
    public void check(Object entity) {
        if (((AcademicYear) entity).isCurrent()) {
            throw new BusinessRuleException("academicYear.current", "The current academic year cannot be deleted.");
        }
    }
}
