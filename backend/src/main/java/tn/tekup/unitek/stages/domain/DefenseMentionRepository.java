package tn.tekup.unitek.stages.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DefenseMentionRepository extends JpaRepository<DefenseMention, UUID> {

    List<DefenseMention> findAllByOrderByMinGradeDescLabelAsc();

    Optional<DefenseMention> findByLabelIgnoreCase(String label);
}
