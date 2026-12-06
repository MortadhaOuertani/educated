package tn.tekup.unitek.examens.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.emploidutemps.api.ScheduleDirectory;
import tn.tekup.unitek.examens.domain.ExamSessionRepository;
import tn.tekup.unitek.parametrage.api.AcademicPeriodInfo;
import tn.tekup.unitek.parametrage.api.AcademicYearInfo;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;

/**
 * The academic calendar of the current year, for every signed-in person (the portals' home pages): the semesters,
 * the exam sessions, then the vacations, public holidays and other days without classes.
 */
@RestController
@Tag(name = "Portal - Academic calendar")
class AcademicCalendarController {

    /** kind: SEMESTER, EXAMS, VACATION, PUBLIC_HOLIDAY or OTHER. */
    record CalendarEventDto(String kind, String label, LocalDate startDate, LocalDate endDate) {
    }

    record AcademicCalendarDto(String yearCode, LocalDate startDate, LocalDate endDate, List<CalendarEventDto> events) {
    }

    private final ParametrageDirectory parametrage;
    private final ExamSessionRepository examSessions;
    private final ScheduleDirectory schedule;

    AcademicCalendarController(ParametrageDirectory parametrage, ExamSessionRepository examSessions,
            ScheduleDirectory schedule) {
        this.parametrage = parametrage;
        this.examSessions = examSessions;
        this.schedule = schedule;
    }

    @GetMapping("/api/me/academic-calendar")
    @Transactional(readOnly = true)
    AcademicCalendarDto calendar() {
        AcademicYearInfo year = parametrage.currentAcademicYear().orElse(null);
        if (year == null) {
            return new AcademicCalendarDto(null, null, null, List.of());
        }
        List<CalendarEventDto> events = new ArrayList<>();
        List<AcademicPeriodInfo> periods = parametrage.periodsOf(year.id());
        periods.forEach(p -> events.add(new CalendarEventDto("SEMESTER", p.name() != null ? p.name() : p.code(),
                p.startDate(), p.endDate())));
        Set<UUID> periodIds = periods.stream().map(AcademicPeriodInfo::id).collect(Collectors.toSet());
        examSessions.findAllByOrderByStartDateDesc().stream()
                .filter(s -> periodIds.contains(s.getAcademicPeriodId()) && s.getStartDate() != null)
                .forEach(s -> events.add(new CalendarEventDto("EXAMS", s.getName(), s.getStartDate(),
                        s.getEndDate() != null ? s.getEndDate() : s.getStartDate())));
        schedule.closuresBetween(year.startDate(), year.endDate())
                .forEach(c -> events.add(new CalendarEventDto(c.type(), c.label(), c.startDate(), c.endDate())));
        events.sort(Comparator.comparing(CalendarEventDto::startDate));
        return new AcademicCalendarDto(year.code(), year.startDate(), year.endDate(), events);
    }
}
