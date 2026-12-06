package tn.tekup.unitek.emploidutemps.domain;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface SessionOccurrenceRepository extends JpaRepository<SessionOccurrence, UUID> {

    List<SessionOccurrence> findAllBySessionDateBetweenOrderBySessionDateAscStartTimeAsc(LocalDate from, LocalDate to);

    List<SessionOccurrence> findAllBySchoolClassIdAndSessionDateBetweenOrderBySessionDateAscStartTimeAsc(
            UUID schoolClassId, LocalDate from, LocalDate to);

    List<SessionOccurrence> findAllByTeacherIdAndSessionDateBetweenOrderBySessionDateAscStartTimeAsc(
            UUID teacherId, LocalDate from, LocalDate to);

    List<SessionOccurrence> findAllByTeachingAssignmentIdIn(java.util.Collection<UUID> teachingAssignmentIds);

    List<SessionOccurrence> findAllByStatusAndSessionDateBetweenOrderBySessionDateAscStartTimeAsc(
            OccurrenceStatus status, LocalDate from, LocalDate to);

    boolean existsBySlot_Id(UUID slotId);

    boolean existsBySlot_Timetable_Id(UUID timetableId);

    /** The days a timetable already has sessions on (published). */
    @Query("select distinct o.sessionDate from SessionOccurrence o where o.slot.timetable.id = :timetableId order by o.sessionDate")
    List<LocalDate> sessionDatesOfTimetable(UUID timetableId);

    List<SessionOccurrence> findAllBySlot_Timetable_IdAndStatusAndSessionDateGreaterThanEqual(UUID timetableId,
            OccurrenceStatus status, LocalDate from);

    /** The sessions that replace one of these. */
    List<SessionOccurrence> findAllByMakeUpOf_IdIn(java.util.Collection<UUID> sessionIds);

    List<SessionOccurrence> findAllBySlot_Timetable_Id(UUID timetableId);
}
