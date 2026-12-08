package tn.tekup.unitek.reunions.domain;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MeetingMinutesRepository extends JpaRepository<MeetingMinutes, UUID> {

    Optional<MeetingMinutes> findByMeeting_Id(UUID meetingId);

    List<MeetingMinutes> findAllByMeeting_IdIn(Collection<UUID> meetingIds);
}
