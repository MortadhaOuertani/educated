package tn.tekup.unitek.examens.api;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

/** A published exam invigilation: who watches, which day, from when to when. */
public record InvigilationInfo(UUID id, UUID teacherId, LocalDate date, LocalTime startTime, LocalTime endTime,
        Integer durationMinutes, UUID studyPlanSubjectId) {
}
