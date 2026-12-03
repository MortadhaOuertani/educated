package tn.tekup.unitek.communication.domain;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import tn.tekup.unitek.shared.domain.Audience;

public interface NewsRepository extends JpaRepository<News, UUID>, JpaSpecificationExecutor<News> {

    List<News> findAllByOrderByCreatedAtDesc();

    List<News> findAllByCreatedByUserIdOrderByCreatedAtDesc(UUID userId);

    List<News> findAllByStatus(NewsStatus status);

    /** The news a file belongs to: as its image or as its attachment. */
    @org.springframework.data.jpa.repository.Query("select distinct n from News n left join n.attachments a "
            + "where n.coverImageFileId = :fileId or a.fileId = :fileId")
    List<News> findAllWithFile(UUID fileId);

    List<News> findAllByStatusAndAudienceInOrderByPublishedAtDesc(NewsStatus status, Collection<Audience> audiences);
}
