package tn.tekup.unitek.communication.domain;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import tn.tekup.unitek.shared.domain.Audience;

public interface NewsRepository extends JpaRepository<News, UUID>, JpaSpecificationExecutor<News> {

    List<News> findAllByOrderByCreatedAtDesc();

    List<News> findAllByStatusAndAudienceInOrderByPublishedAtDesc(NewsStatus status, Collection<Audience> audiences);
}
