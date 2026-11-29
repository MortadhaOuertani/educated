package tn.tekup.unitek.finances.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TeacherStatementRepository extends JpaRepository<TeacherStatement, UUID> {

    Optional<TeacherStatement> findByTeacherIdAndYearAndMonth(UUID teacherId, int year, int month);

    List<TeacherStatement> findAllByYearAndMonth(int year, int month);

    List<TeacherStatement> findAllByTeacherId(UUID teacherId);
}
