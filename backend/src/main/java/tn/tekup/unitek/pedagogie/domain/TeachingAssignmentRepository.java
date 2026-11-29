package tn.tekup.unitek.pedagogie.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import tn.tekup.unitek.shared.domain.SessionType;

public interface TeachingAssignmentRepository extends JpaRepository<TeachingAssignment, UUID>, JpaSpecificationExecutor<TeachingAssignment> {

    List<TeachingAssignment> findAllByTeacher_IdAndAcademicYearId(UUID teacherId, UUID academicYearId);

    List<TeachingAssignment> findAllBySchoolClassId(UUID schoolClassId);

    List<TeachingAssignment> findAllByAcademicYearId(UUID academicYearId);

    List<TeachingAssignment> findAllByTeacher_Id(UUID teacherId);

    boolean existsByStudyPlanSubject_IdAndSchoolClassIdAndSessionType(UUID studyPlanSubjectId, UUID schoolClassId,
            SessionType sessionType);
}
