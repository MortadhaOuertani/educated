package tn.tekup.unitek.stages.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface InternshipRepository extends JpaRepository<Internship, UUID>, JpaSpecificationExecutor<Internship> {

    List<Internship> findAllByStudentIdOrderByCreatedAtDesc(UUID studentId);

    List<Internship> findAllByAcademicSupervisorIdOrderByCreatedAtDesc(UUID teacherId);

    List<Internship> findAllByStatusOrderByCreatedAt(InternshipStatus status);

    List<Internship> findAllByOrderByCreatedAtDesc();

    List<Internship> findAllByStudentIdAndAcademicYearIdAndNature_Id(UUID studentId, UUID academicYearId,
            UUID natureId);

    long countByAcademicYearId(UUID academicYearId);

    boolean existsByNature_Id(UUID natureId);

    List<Internship> findAllByFollowUpTeacherIdOrderByCreatedAtDesc(UUID teacherId);

    boolean existsByCampaign_Id(UUID campaignId);

    long countByCampaign_Id(UUID campaignId);
}
