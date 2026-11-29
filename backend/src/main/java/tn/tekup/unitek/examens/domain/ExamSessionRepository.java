package tn.tekup.unitek.examens.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface ExamSessionRepository extends JpaRepository<ExamSession, UUID>, JpaSpecificationExecutor<ExamSession> {

    List<ExamSession> findAllByOrderByStartDateDesc();
}
