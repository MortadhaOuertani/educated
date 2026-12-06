package tn.tekup.unitek.stages.service;

import org.springframework.stereotype.Component;
import tn.tekup.unitek.shared.archive.ArchiveGuard;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.stages.domain.InternshipCampaign;
import tn.tekup.unitek.stages.domain.InternshipRepository;

/** A request session that received requests cannot be deleted. */
@Component
class InternshipCampaignArchiveGuard implements ArchiveGuard {

    private final InternshipRepository internships;

    InternshipCampaignArchiveGuard(InternshipRepository internships) {
        this.internships = internships;
    }

    @Override
    public String type() {
        return "InternshipCampaign";
    }

    @Override
    public void check(Object entity) {
        if (internships.existsByCampaign_Id(((InternshipCampaign) entity).getId())) {
            throw new BusinessRuleException("internshipCampaign.used", "Students already declared in this session.");
        }
    }
}
