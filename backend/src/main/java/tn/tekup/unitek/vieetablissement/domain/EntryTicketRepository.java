package tn.tekup.unitek.vieetablissement.domain;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface EntryTicketRepository extends JpaRepository<EntryTicket, UUID>, JpaSpecificationExecutor<EntryTicket> {

    List<EntryTicket> findAllByStudentIdOrderByValidForDateDesc(UUID studentId);

    List<EntryTicket> findAllByValidForDateOrderByCreatedAt(LocalDate date);
}
