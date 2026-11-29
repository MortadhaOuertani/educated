package tn.tekup.unitek.pedagogie.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface TeacherGradeRepository extends JpaRepository<TeacherGrade, UUID>, JpaSpecificationExecutor<TeacherGrade> {

    Optional<TeacherGrade> findByCode(String code);

    List<TeacherGrade> findAllByOrderByCode();
}
