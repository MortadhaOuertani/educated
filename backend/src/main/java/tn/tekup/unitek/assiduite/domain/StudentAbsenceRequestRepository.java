package tn.tekup.unitek.assiduite.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface StudentAbsenceRequestRepository extends JpaRepository<StudentAbsenceRequest, UUID>, JpaSpecificationExecutor<StudentAbsenceRequest> {

    List<StudentAbsenceRequest> findAllByStudentIdOrderByCreatedAtDesc(UUID studentId);

    List<StudentAbsenceRequest> findAllByStatusOrderByCreatedAt(RequestStatus status);

    List<StudentAbsenceRequest> findAllByOrderByCreatedAtDesc();

    long countByStatus(RequestStatus status);
}
