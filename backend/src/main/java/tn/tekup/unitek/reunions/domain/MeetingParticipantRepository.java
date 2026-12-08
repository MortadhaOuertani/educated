package tn.tekup.unitek.reunions.domain;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MeetingParticipantRepository extends JpaRepository<MeetingParticipant, UUID> {

    List<MeetingParticipant> findAllByMeeting_IdOrderByCreatedAt(UUID meetingId);

    List<MeetingParticipant> findAllByMeeting_IdIn(Collection<UUID> meetingIds);

    List<MeetingParticipant> findAllByUserId(UUID userId);
}
