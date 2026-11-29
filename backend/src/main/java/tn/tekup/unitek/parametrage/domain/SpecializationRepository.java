package tn.tekup.unitek.parametrage.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface SpecializationRepository extends JpaRepository<Specialization, UUID>, JpaSpecificationExecutor<Specialization> {

    List<Specialization> findAllByOrderByCode();
}
