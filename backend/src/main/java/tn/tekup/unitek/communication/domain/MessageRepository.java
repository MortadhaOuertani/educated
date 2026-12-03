package tn.tekup.unitek.communication.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface MessageRepository extends JpaRepository<Message, UUID>, JpaSpecificationExecutor<Message> {

    List<Message> findAllByCreatedByUserIdOrderByCreatedAtDesc(UUID userId);

    List<Message> findAllByReplyTo_IdOrderByCreatedAt(UUID messageId);

    /** The messages a file is attached to. */
    @org.springframework.data.jpa.repository.Query("select a.message from MessageAttachment a where a.fileId = :fileId")
    List<Message> findAllWithFile(UUID fileId);
}
