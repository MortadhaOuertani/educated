package tn.tekup.unitek.vieetablissement.domain;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface AccessEventRepository extends JpaRepository<AccessEvent, UUID>, JpaSpecificationExecutor<AccessEvent> {

    List<AccessEvent> findAllByOccurredAtBetweenOrderByOccurredAtDesc(Instant from, Instant to);
}
