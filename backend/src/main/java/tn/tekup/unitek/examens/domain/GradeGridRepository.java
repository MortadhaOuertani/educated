package tn.tekup.unitek.examens.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import tn.tekup.unitek.shared.domain.AssessmentType;

public interface GradeGridRepository extends JpaRepository<GradeGrid, UUID> {

    Optional<GradeGrid> findByStudyPlanSubjectIdAndSchoolClassIdAndAcademicPeriodIdAndAssessmentType(
            UUID studyPlanSubjectId, UUID schoolClassId, UUID academicPeriodId, AssessmentType assessmentType);

    List<GradeGrid> findAllBySchoolClassIdAndAcademicPeriodId(UUID schoolClassId, UUID academicPeriodId);

    List<GradeGrid> findAllBySchoolClassIdAndAcademicPeriodIdAndStatus(UUID schoolClassId, UUID academicPeriodId,
            GradeGridStatus status);

    /** With the grades, read in one query. */
    @EntityGraph(attributePaths = "entries")
    List<GradeGrid> findAllByAcademicPeriodIdIn(List<UUID> academicPeriodIds);
}
