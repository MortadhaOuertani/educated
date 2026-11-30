package tn.tekup.unitek.finances.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TeacherPaymentLineRepository extends JpaRepository<TeacherPaymentLine, UUID> {

    /** Whether this work of this teacher is already in a payment that was not cancelled. */
    boolean existsByKindAndSourceIdAndPayment_TeacherIdAndPayment_StatusNot(TeacherFeeKind kind, UUID sourceId,
            UUID teacherId, TeacherPaymentStatus status);

    /** The lines of this teacher's live sheets (not cancelled): what of his work is paid or to pay. */
    List<TeacherPaymentLine> findAllByPayment_TeacherIdAndPayment_StatusNot(UUID teacherId,
            TeacherPaymentStatus status);

    /** The lines of all live sheets for work of these days. */
    List<TeacherPaymentLine> findAllByPayment_StatusNotAndWorkDateBetween(TeacherPaymentStatus status,
            java.time.LocalDate from, java.time.LocalDate to);

    /** Whether some work of these days is in a live sheet of this teacher. */
    boolean existsByPayment_TeacherIdAndPayment_StatusNotAndWorkDateBetween(UUID teacherId,
            TeacherPaymentStatus status, java.time.LocalDate from, java.time.LocalDate to);
}
