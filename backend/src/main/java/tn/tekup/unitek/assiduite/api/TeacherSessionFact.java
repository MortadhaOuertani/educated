package tn.tekup.unitek.assiduite.api;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * What the attendance module knows about one session of a teacher, for the monthly statement (état de réalisation):
 * his presence (PRESENT, ABSENT, REPLACED, or null when not recorded yet), the hours counted and whether the staff
 * validated them, when the call was opened and confirmed (the real start and end), and how many students were
 * called and absent (all absent: a collective absence).
 */
public record TeacherSessionFact(UUID sessionId, UUID teacherAttendanceId, String presence, BigDecimal hours,
        boolean validated, Instant callOpenedAt, Instant callConfirmedAt, int students, int absentStudents) {

    /** Every student called was absent. */
    public boolean collectiveAbsence() {
        return students > 0 && absentStudents == students;
    }
}
