package tn.tekup.unitek.finances.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PaymentPeriodRepository extends JpaRepository<PaymentPeriod, UUID> {

    List<PaymentPeriod> findAllByOrderByAfterStudiesAscStartMonthsAfterAscLabelAsc();

    Optional<PaymentPeriod> findByLabelIgnoreCase(String label);
}
