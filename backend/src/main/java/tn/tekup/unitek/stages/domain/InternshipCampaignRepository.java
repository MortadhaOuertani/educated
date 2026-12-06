package tn.tekup.unitek.stages.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface InternshipCampaignRepository
        extends JpaRepository<InternshipCampaign, UUID>, JpaSpecificationExecutor<InternshipCampaign> {

    List<InternshipCampaign> findAllByAcademicYearIdAndYearNumber(UUID academicYearId, int yearNumber);

    List<InternshipCampaign> findAllByOrderByOpensOnDesc();

    boolean existsByNature_Id(UUID natureId);
}
