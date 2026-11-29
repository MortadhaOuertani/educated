package tn.tekup.unitek.stages.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface DefenseSessionRepository extends JpaRepository<DefenseSession, UUID>, JpaSpecificationExecutor<DefenseSession> {

    List<DefenseSession> findAllByOrderByStartDateDesc();
}
