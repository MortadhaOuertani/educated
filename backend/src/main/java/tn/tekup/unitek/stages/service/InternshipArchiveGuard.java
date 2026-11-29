package tn.tekup.unitek.stages.service;

import org.springframework.stereotype.Component;
import tn.tekup.unitek.shared.archive.ArchiveGuard;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.stages.domain.DefenseRepository;
import tn.tekup.unitek.stages.domain.Internship;

/** An internship with a defense cannot be deleted. */
@Component
class InternshipArchiveGuard implements ArchiveGuard {

    private final DefenseRepository defenses;

    InternshipArchiveGuard(DefenseRepository defenses) {
        this.defenses = defenses;
    }

    @Override
    public String type() {
        return "Internship";
    }

    @Override
    public void check(Object entity) {
        if (defenses.existsByInternship_Id(((Internship) entity).getId())) {
            throw new BusinessRuleException("internship.defense", "This internship has a defense: delete the defense first.");
        }
    }
}
