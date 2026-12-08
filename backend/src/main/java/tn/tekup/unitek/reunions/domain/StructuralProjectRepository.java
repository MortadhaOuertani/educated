package tn.tekup.unitek.reunions.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StructuralProjectRepository extends JpaRepository<StructuralProject, UUID> {

    List<StructuralProject> findAllByOrderByCode();

    List<StructuralProject> findAllByCodeIgnoreCase(String code);
}
