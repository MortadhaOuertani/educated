package tn.tekup.unitek.emploidutemps.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface SessionKindRepository extends JpaRepository<SessionKind, UUID>, JpaSpecificationExecutor<SessionKind> {

    List<SessionKind> findAllByOrderByName();
}
