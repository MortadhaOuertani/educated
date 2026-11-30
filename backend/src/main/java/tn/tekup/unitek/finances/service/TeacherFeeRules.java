package tn.tekup.unitek.finances.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.YearMonth;

/**
 * Who is paid for what (honoraires):
 * <ul>
 * <li>A vacataire is paid for all his work: every hour taught, day or evening, every invigilation, every PFE student
 * he supervises and every jury seat.</li>
 * <li>A permanent teacher's day work is covered by his salary up to his grade's hours per semester: he is paid for
 * the day hours beyond them (extra hours), for evening hours, evening invigilations and evening juries, and for the
 * PFE students above his grade's number (12 by default) in the same academic year.</li>
 * </ul>
 * A day hour and an evening hour each have their own price on the grade. Work that starts at or after the first evening time slot is evening work.
 * <p>
 * Honoraires are paid by semester: September to February, then March to August.
 */
final class TeacherFeeRules {

    /** PFE students a permanent teacher supervises without extra pay when his grade does not say. */
    static final int DEFAULT_STUDENTS_TO_SUPERVISE = 12;

    private TeacherFeeRules() {
    }

    /**
     * The last day of work counted: the end of the period, or today when the period is not over (an invigilation or
     * a defense planned later is paid once it happens).
     */
    static LocalDate doneBy(LocalDate end, LocalDate today) {
        return end.isAfter(today) ? today : end;
    }

    /** A month can be checked and approved once it has started: a month still to come holds no work done yet. */
    static boolean hasStarted(YearMonth month, LocalDate today) {
        return !month.atDay(1).isAfter(today);
    }

    /** The first month of the pay semester holding this month: September (to February) or March (to August). */
    static YearMonth semesterFirstMonth(YearMonth month) {
        int m = month.getMonthValue();
        if (m >= 9) {
            return YearMonth.of(month.getYear(), 9);
        }
        return m <= 2 ? YearMonth.of(month.getYear() - 1, 9) : YearMonth.of(month.getYear(), 3);
    }

    /** The first day of the pay semester holding this day (1 September or 1 March). */
    static LocalDate semesterStart(LocalDate day) {
        return semesterFirstMonth(YearMonth.from(day)).atDay(1);
    }

    /** The last day of the pay semester holding this day (end of February or 31 August). */
    static LocalDate semesterEnd(LocalDate day) {
        return semesterFirstMonth(YearMonth.from(day)).plusMonths(5).atEndOfMonth();
    }

    static boolean isEvening(LocalTime start, LocalTime eveningStart) {
        return start != null && !start.isBefore(eveningStart);
    }

    /** Teaching, invigilation and jury work: always for a vacataire, only in the evening for a permanent teacher. */
    static boolean paysWork(boolean permanent, boolean evening) {
        return !permanent || evening;
    }

    /**
     * A PFE student: always for a vacataire; for a permanent teacher only from the student after his grade's number
     * (with 12, the 13th student of the year is the first one paid). {@code rank} counts from 1.
     */
    static boolean paysSupervision(boolean permanent, int rank, Integer studentsToSupervise) {
        int included = studentsToSupervise == null ? DEFAULT_STUDENTS_TO_SUPERVISE : studentsToSupervise;
        return !permanent || rank > included;
    }

    /**
     * The part of a permanent teacher's day session paid as extra hours: what goes beyond his grade's hours per
     * semester (294 h for an engineer), counting the day hours already taught this semester. None without a number.
     */
    static BigDecimal extraDayHours(BigDecimal doneBefore, BigDecimal hours, Integer semesterHours) {
        if (semesterHours == null) {
            return BigDecimal.ZERO;
        }
        BigDecimal stillDue = BigDecimal.valueOf(semesterHours).subtract(doneBefore).max(BigDecimal.ZERO);
        return hours.subtract(stillDue).max(BigDecimal.ZERO);
    }

    /** Hours of an exam: its duration if set, else from its start to its end. */
    static BigDecimal examHours(Integer durationMinutes, LocalTime start, LocalTime end) {
        long minutes = durationMinutes != null ? durationMinutes
                : start != null && end != null ? Duration.between(start, end).toMinutes() : 0;
        return BigDecimal.valueOf(minutes).divide(BigDecimal.valueOf(60), 2, RoundingMode.HALF_UP);
    }

    /** Quantity times price, a missing price counting as 0 (the line still shows the work, at 0 TND). */
    static BigDecimal amount(BigDecimal quantity, BigDecimal rate) {
        return rate == null ? BigDecimal.ZERO : quantity.multiply(rate).setScale(3, RoundingMode.HALF_UP);
    }
}
