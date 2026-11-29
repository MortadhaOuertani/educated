package tn.tekup.unitek.vieetablissement.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface InfirmaryVisitRepository extends JpaRepository<InfirmaryVisit, UUID>, JpaSpecificationExecutor<InfirmaryVisit> {

    List<InfirmaryVisit> findAllByOrderByVisitedAtDesc();

    List<InfirmaryVisit> findAllByStudentIdOrderByVisitedAtDesc(UUID studentId);
}
