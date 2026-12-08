package tn.tekup.unitek.reunions.domain;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface MeetingRepository extends JpaRepository<Meeting, UUID>, JpaSpecificationExecutor<Meeting> {

    List<Meeting> findAllByIcalUid(String icalUid);

    List<Meeting> findAllBySeriesIdOrderByMeetingDate(UUID seriesId);

    List<Meeting> findAllByMeetingDateBetween(LocalDate from, LocalDate to);

    boolean existsByType_Id(UUID typeId);

    boolean existsByProject_Id(UUID projectId);
}
