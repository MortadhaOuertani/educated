package tn.tekup.unitek.vieetablissement.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface AccessPointRepository extends JpaRepository<AccessPoint, UUID>, JpaSpecificationExecutor<AccessPoint> {

    Optional<AccessPoint> findByCode(String code);

    List<AccessPoint> findAllByOrderByCode();
}
