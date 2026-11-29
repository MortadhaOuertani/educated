package tn.tekup.unitek.finances.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface TeacherPaymentRepository extends JpaRepository<TeacherPayment, UUID>, JpaSpecificationExecutor<TeacherPayment> {

    List<TeacherPayment> findAllByTeacherIdOrderByPeriodFromDesc(UUID teacherId);

    List<TeacherPayment> findAllByOrderByCreatedAtDesc();
}
