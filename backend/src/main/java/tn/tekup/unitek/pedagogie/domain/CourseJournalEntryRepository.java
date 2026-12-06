package tn.tekup.unitek.pedagogie.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CourseJournalEntryRepository extends JpaRepository<CourseJournalEntry, UUID> {

    List<CourseJournalEntry> findAllByTeachingAssignment_IdOrderByCreatedAtDesc(UUID teachingAssignmentId);

    boolean existsBySessionOccurrenceId(UUID sessionOccurrenceId);

    void deleteAllBySessionOccurrenceIdIn(java.util.Collection<UUID> sessionOccurrenceIds);
}
