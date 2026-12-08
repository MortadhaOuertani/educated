package tn.tekup.unitek.reunions.domain;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CalendarFeedRepository extends JpaRepository<CalendarFeed, UUID> {

    Optional<CalendarFeed> findByUserId(UUID userId);

    Optional<CalendarFeed> findByToken(String token);
}
