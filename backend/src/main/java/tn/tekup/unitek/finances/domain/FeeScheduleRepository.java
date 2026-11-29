package tn.tekup.unitek.finances.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface FeeScheduleRepository extends JpaRepository<FeeSchedule, UUID>, JpaSpecificationExecutor<FeeSchedule> {

    List<FeeSchedule> findAllByAcademicYearIdOrderByFeeType(UUID academicYearId);

    List<FeeSchedule> findAllByAcademicYearIdAndStudyLevelIdAndActiveTrue(UUID academicYearId, UUID studyLevelId);
}
