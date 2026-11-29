package tn.tekup.unitek.parametrage.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface SchoolClassRepository extends JpaRepository<SchoolClass, UUID>, JpaSpecificationExecutor<SchoolClass> {

    List<SchoolClass> findAllByAcademicYear_IdOrderByCode(UUID academicYearId);

    List<SchoolClass> findAllByAcademicYear_IdAndStudyLevel_IdOrderByCode(UUID academicYearId, UUID studyLevelId);
}
