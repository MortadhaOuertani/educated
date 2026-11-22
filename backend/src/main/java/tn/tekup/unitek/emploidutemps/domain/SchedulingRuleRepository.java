package tn.tekup.unitek.emploidutemps.domain;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SchedulingRuleRepository extends JpaRepository<SchedulingRule, UUID> {
}
