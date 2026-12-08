package tn.tekup.unitek.parametrage.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface DepartmentRepository extends JpaRepository<Department, UUID>, JpaSpecificationExecutor<Department> {

    List<Department> findAllByOrderByCode();

    List<Department> findAllByCodeIgnoreCase(String code);
}
