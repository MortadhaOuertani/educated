package tn.tekup.unitek.parametrage.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface DiplomaRepository extends JpaRepository<Diploma, UUID>, JpaSpecificationExecutor<Diploma> {

    List<Diploma> findAllByOrderByCode();

    List<Diploma> findAllByCodeIgnoreCase(String code);
}
