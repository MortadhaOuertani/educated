package tn.tekup.unitek.reunions.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MeetingDocumentRepository extends JpaRepository<MeetingDocument, UUID> {

    List<MeetingDocument> findAllByMeeting_IdOrderByTitleAscVersionNumberDesc(UUID meetingId);

    List<MeetingDocument> findAllByDocumentKeyOrderByVersionNumberDesc(UUID documentKey);
}
