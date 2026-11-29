package tn.tekup.unitek.scolarite.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface EnrollmentRepository extends JpaRepository<Enrollment, UUID>, JpaSpecificationExecutor<Enrollment> {

    List<Enrollment> findAllByStudent_IdOrderByEnrollmentDateDesc(UUID studentId);

    /** The enrollments of a year with their student and classes, read in one query. */
    @EntityGraph(attributePaths = {"student", "assignments"})
    List<Enrollment> findAllByAcademicYearId(UUID academicYearId);

    boolean existsByStudent_IdAndAcademicYearIdAndStatusNot(UUID studentId, UUID academicYearId, EnrollmentStatus status);
}
