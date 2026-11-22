package tn.tekup.unitek.scolarite.domain;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PrintLogRepository extends JpaRepository<PrintLog, UUID> {
}
