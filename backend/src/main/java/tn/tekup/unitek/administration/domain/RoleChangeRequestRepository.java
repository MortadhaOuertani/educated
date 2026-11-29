package tn.tekup.unitek.administration.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface RoleChangeRequestRepository extends JpaRepository<RoleChangeRequest, UUID>, JpaSpecificationExecutor<RoleChangeRequest> {

    boolean existsByRole_Id(UUID roleId);

    List<RoleChangeRequest> findAllByStatusOrderByCreatedAt(ApprovalStatus status);
}
