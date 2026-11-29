package tn.tekup.unitek.stages.api;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

/** A teacher's seat on a defense jury: president or member, or rapporteur (paid at its own price). */
public record JuryDutyInfo(UUID defenseId, UUID teacherId, boolean reporter, LocalDate date, LocalTime startTime,
        String title) {
}
