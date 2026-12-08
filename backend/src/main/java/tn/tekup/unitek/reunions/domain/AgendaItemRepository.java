package tn.tekup.unitek.reunions.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AgendaItemRepository extends JpaRepository<AgendaItem, UUID> {

    List<AgendaItem> findAllByMeeting_IdOrderByPosition(UUID meetingId);

    @org.springframework.data.jpa.repository.Query("select a.meeting.id from AgendaItem a where lower(a.title) like :pattern or lower(a.notes) like :pattern")
    List<UUID> meetingIdsMatching(@org.springframework.data.repository.query.Param("pattern") String pattern);
}
