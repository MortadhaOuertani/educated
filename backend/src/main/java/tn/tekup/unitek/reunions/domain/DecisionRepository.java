package tn.tekup.unitek.reunions.domain;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DecisionRepository extends JpaRepository<Decision, UUID> {

    List<Decision> findAllByMeeting_IdOrderByPosition(UUID meetingId);

    List<Decision> findAllByMeeting_IdIn(Collection<UUID> meetingIds);

    @org.springframework.data.jpa.repository.Query("select d.meeting.id from Decision d where lower(d.text) like :pattern")
    List<UUID> meetingIdsMatching(@org.springframework.data.repository.query.Param("pattern") String pattern);

    @org.springframework.data.jpa.repository.Query("select distinct d.meeting.id from Decision d join d.tagIds t where t = :tagId")
    List<UUID> meetingIdsTagged(@org.springframework.data.repository.query.Param("tagId") UUID tagId);
}
