package tn.tekup.unitek.pedagogie.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface TeacherRepository extends JpaRepository<Teacher, UUID>, JpaSpecificationExecutor<Teacher> {

    boolean existsByGrade_Id(UUID gradeId);

    Optional<Teacher> findByEmployeeNumber(String employeeNumber);

    List<Teacher> findAllByOrderByPersonLastNameAscPersonFirstNameAsc();
}
