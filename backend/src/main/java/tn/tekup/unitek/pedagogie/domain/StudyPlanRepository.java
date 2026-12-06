package tn.tekup.unitek.pedagogie.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface StudyPlanRepository extends JpaRepository<StudyPlan, UUID>, JpaSpecificationExecutor<StudyPlan> {

    Optional<StudyPlan> findByCode(String code);

    List<StudyPlan> findAllByOrderByCode();

    Optional<StudyPlan> findFirstByStudyLevelIdAndSemesterNumberAndAcademicYearIdOrderByCode(UUID studyLevelId,
            Integer semesterNumber, UUID academicYearId);

    List<StudyPlan> findAllByAcademicYearId(UUID academicYearId);

    boolean existsByStudyLevelIdAndSemesterNumberAndAcademicYearId(UUID studyLevelId, Integer semesterNumber,
            UUID academicYearId);
}
