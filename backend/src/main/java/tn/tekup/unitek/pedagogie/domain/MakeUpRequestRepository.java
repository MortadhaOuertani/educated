package tn.tekup.unitek.pedagogie.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface MakeUpRequestRepository extends JpaRepository<MakeUpRequest, UUID>, JpaSpecificationExecutor<MakeUpRequest> {

    List<MakeUpRequest> findAllByTeacher_IdOrderByCreatedAtDesc(UUID teacherId);

    List<MakeUpRequest> findAllByStatusOrderByCreatedAt(MakeUpStatus status);

    List<MakeUpRequest> findAllByOrderByCreatedAtDesc();

    List<MakeUpRequest> findAllByOriginalOccurrenceIdIn(java.util.Collection<UUID> occurrenceIds);

    List<MakeUpRequest> findAllByMakeUpOccurrenceIdIn(java.util.Collection<UUID> occurrenceIds);
}
