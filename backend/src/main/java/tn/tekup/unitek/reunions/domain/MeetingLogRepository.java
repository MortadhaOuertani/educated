package tn.tekup.unitek.reunions.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MeetingLogRepository extends JpaRepository<MeetingLog, UUID> {

    List<MeetingLog> findAllByMeeting_IdOrderByCreatedAtDesc(UUID meetingId);
}
