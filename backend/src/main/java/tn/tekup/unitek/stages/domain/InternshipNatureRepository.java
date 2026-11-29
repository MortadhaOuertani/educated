package tn.tekup.unitek.stages.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface InternshipNatureRepository extends JpaRepository<InternshipNature, UUID>, JpaSpecificationExecutor<InternshipNature> {

    Optional<InternshipNature> findByCode(String code);

    List<InternshipNature> findAllByOrderByCode();
}
