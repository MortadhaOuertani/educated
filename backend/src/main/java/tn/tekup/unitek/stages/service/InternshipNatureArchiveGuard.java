package tn.tekup.unitek.stages.service;

import org.springframework.stereotype.Component;
import tn.tekup.unitek.shared.archive.ArchiveGuard;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.stages.domain.InternshipNature;
import tn.tekup.unitek.stages.domain.InternshipRepository;

/** A nature with internships cannot be deleted. */
@Component
class InternshipNatureArchiveGuard implements ArchiveGuard {

    private final InternshipRepository internships;

    InternshipNatureArchiveGuard(InternshipRepository internships) {
        this.internships = internships;
    }

    @Override
    public String type() {
        return "InternshipNature";
    }

    @Override
    public void check(Object entity) {
        if (internships.existsByNature_Id(((InternshipNature) entity).getId())) {
            throw new BusinessRuleException("internshipNature.used", "Internships of this kind exist.");
        }
    }
}
