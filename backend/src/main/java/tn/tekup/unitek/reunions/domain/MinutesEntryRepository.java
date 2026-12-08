package tn.tekup.unitek.reunions.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MinutesEntryRepository extends JpaRepository<MinutesEntry, UUID> {

    List<MinutesEntry> findAllByMinutes_IdOrderByPosition(UUID minutesId);

    List<MinutesEntry> findAllByTagIdsContains(UUID tagId);

    @org.springframework.data.jpa.repository.Query("select e.minutes.meeting.id from MinutesEntry e where lower(e.text) like :pattern or lower(e.minutes.summary) like :pattern")
    List<UUID> meetingIdsMatching(@org.springframework.data.repository.query.Param("pattern") String pattern);

    @org.springframework.data.jpa.repository.Query("select distinct e.minutes.meeting.id from MinutesEntry e join e.tagIds t where t = :tagId")
    List<UUID> meetingIdsTagged(@org.springframework.data.repository.query.Param("tagId") UUID tagId);
}
