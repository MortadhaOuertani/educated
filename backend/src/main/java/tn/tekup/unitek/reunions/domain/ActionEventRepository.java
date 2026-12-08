package tn.tekup.unitek.reunions.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ActionEventRepository extends JpaRepository<ActionEvent, UUID> {

    List<ActionEvent> findAllByAction_IdOrderByCreatedAt(UUID actionId);
}
