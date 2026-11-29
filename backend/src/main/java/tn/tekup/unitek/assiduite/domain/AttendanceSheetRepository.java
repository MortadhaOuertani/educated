package tn.tekup.unitek.assiduite.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AttendanceSheetRepository extends JpaRepository<AttendanceSheet, UUID> {

    Optional<AttendanceSheet> findBySessionOccurrenceId(UUID sessionOccurrenceId);

    List<AttendanceSheet> findAllBySessionOccurrenceIdIn(java.util.Collection<UUID> sessionOccurrenceIds);
}
