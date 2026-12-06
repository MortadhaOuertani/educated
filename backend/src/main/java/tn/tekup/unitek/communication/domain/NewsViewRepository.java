package tn.tekup.unitek.communication.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NewsViewRepository extends JpaRepository<NewsView, UUID> {

    boolean existsByNewsIdAndUserId(UUID newsId, UUID userId);

    List<NewsView> findByNewsId(UUID newsId);

    long countByNewsId(UUID newsId);
}
