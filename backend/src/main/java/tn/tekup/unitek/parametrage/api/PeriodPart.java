package tn.tekup.unitek.parametrage.api;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.List;

/**
 * A part of a semester: P1 is its first 7 weeks, P2 the next 7 (the rest of the semester is exams and holidays).
 * Weeks are counted from the Monday of the semester's first week.
 */
// shortcut: fixed 2 x 7 weeks computed from the start date; store parts in the database if universities need other splits.
public record PeriodPart(String code, int firstWeek, int lastWeek, LocalDate startDate, LocalDate endDate) {

    public static final int WEEKS_PER_PART = 7;

    public static List<PeriodPart> of(LocalDate semesterStart, LocalDate semesterEnd) {
        return List.of(part("P1", 1, semesterStart, semesterEnd), part("P2", 2, semesterStart, semesterEnd));
    }

    /** Monday of the given week of the semester (week 1 is the week containing the start date). */
    public static LocalDate weekStart(LocalDate semesterStart, int week) {
        return semesterStart.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).plusWeeks(week - 1L);
    }

    private static PeriodPart part(String code, int index, LocalDate start, LocalDate end) {
        int first = (index - 1) * WEEKS_PER_PART + 1;
        int last = index * WEEKS_PER_PART;
        LocalDate from = first == 1 ? start : weekStart(start, first);
        LocalDate to = weekStart(start, last).plusDays(6);
        return new PeriodPart(code, first, last, from, to.isAfter(end) ? end : to);
    }
}
