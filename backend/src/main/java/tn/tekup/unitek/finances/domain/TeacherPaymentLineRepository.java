package tn.tekup.unitek.finances.domain;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TeacherPaymentLineRepository extends JpaRepository<TeacherPaymentLine, UUID> {

    /** Whether this work of this teacher is already in a payment that was not cancelled. */
    boolean existsByKindAndSourceIdAndPayment_TeacherIdAndPayment_StatusNot(TeacherFeeKind kind, UUID sourceId,
            UUID teacherId, TeacherPaymentStatus status);
}
