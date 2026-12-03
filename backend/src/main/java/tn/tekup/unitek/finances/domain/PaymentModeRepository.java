package tn.tekup.unitek.finances.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface PaymentModeRepository extends JpaRepository<PaymentMode, UUID>, JpaSpecificationExecutor<PaymentMode> {

    List<PaymentMode> findAllByOrderByCode();

    Optional<PaymentMode> findByCodeIgnoreCase(String code);
}
