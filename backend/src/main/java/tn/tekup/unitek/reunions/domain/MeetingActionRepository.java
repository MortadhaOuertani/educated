package tn.tekup.unitek.reunions.domain;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MeetingActionRepository extends JpaRepository<MeetingAction, UUID> {

    List<MeetingAction> findAllByMeeting_IdOrderByCreatedAt(UUID meetingId);

    List<MeetingAction> findAllByFollowUpMeeting_IdOrderByCreatedAt(UUID meetingId);

    List<MeetingAction> findAllByOwnerUserIdOrderByDueDate(UUID ownerUserId);

    List<MeetingAction> findAllByMeeting_IdIn(Collection<UUID> meetingIds);

    List<MeetingAction> findAllByStatusNot(ActionStatus status);

    @org.springframework.data.jpa.repository.Query("select distinct a.meeting.id from MeetingAction a join a.tagIds t where t = :tagId")
    List<UUID> meetingIdsTagged(@org.springframework.data.repository.query.Param("tagId") UUID tagId);
}
