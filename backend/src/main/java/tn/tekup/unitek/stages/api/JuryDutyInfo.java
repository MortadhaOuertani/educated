package tn.tekup.unitek.stages.api;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

/**
 * A teacher's seat on a defense jury: role PRESIDENT or MEMBER (paid the jury price), or REPORTER (the rapporteur's
 * price), with the defense's day, time and internship title.
 */
public record JuryDutyInfo(UUID defenseId, UUID teacherId, String role, LocalDate date, LocalTime startTime,
        String title) {

    public boolean reporter() {
        return "REPORTER".equals(role);
    }
}
