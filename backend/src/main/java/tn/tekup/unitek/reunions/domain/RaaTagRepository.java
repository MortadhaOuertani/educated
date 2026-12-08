package tn.tekup.unitek.reunions.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RaaTagRepository extends JpaRepository<RaaTag, UUID> {

    List<RaaTag> findAllByOrderByLabel();

    List<RaaTag> findAllByLabelIgnoreCase(String label);
}
