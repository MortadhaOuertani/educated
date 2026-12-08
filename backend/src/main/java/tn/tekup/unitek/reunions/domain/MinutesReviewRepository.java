package tn.tekup.unitek.reunions.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MinutesReviewRepository extends JpaRepository<MinutesReview, UUID> {

    List<MinutesReview> findAllByMinutes_IdOrderByCreatedAt(UUID minutesId);
}
