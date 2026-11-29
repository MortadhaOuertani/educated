package tn.tekup.unitek.emploidutemps.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import tn.tekup.unitek.emploidutemps.domain.CalendarClosure;
import tn.tekup.unitek.emploidutemps.domain.CalendarClosureRepository;
import tn.tekup.unitek.emploidutemps.domain.ClosureType;
import tn.tekup.unitek.emploidutemps.domain.SessionOccurrence;
import tn.tekup.unitek.emploidutemps.domain.SessionOccurrenceRepository;
import tn.tekup.unitek.emploidutemps.domain.TimeSlotTemplateRepository;
import tn.tekup.unitek.emploidutemps.domain.Timetable;
import tn.tekup.unitek.emploidutemps.domain.TimetableRepository;
import tn.tekup.unitek.emploidutemps.domain.TimetableSlot;
import tn.tekup.unitek.emploidutemps.domain.TimetableSlotRepository;
import tn.tekup.unitek.emploidutemps.domain.TimetableStatus;
import tn.tekup.unitek.emploidutemps.domain.WeekPattern;
import tn.tekup.unitek.emploidutemps.service.SlotControlService.Conflict;
import tn.tekup.unitek.emploidutemps.service.SlotControlService.ConflictKind;
import tn.tekup.unitek.parametrage.api.AcademicPeriodInfo;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;

class CalendarAndSlotControlTest {

    @Test
    void publishingSkipsTheDaysWithoutClasses() {
        // A semester of two weeks, Monday 7 to Sunday 20 December 2026; a Tuesday class; Tuesday 8 is a holiday.
        UUID periodId = UUID.randomUUID();
        Timetable timetable = new Timetable();
        timetable.setSchoolClassId(UUID.randomUUID());
        timetable.setAcademicPeriodId(periodId);
        timetable.setStatus(TimetableStatus.DRAFT);
        timetable.setValidFrom(LocalDate.of(2026, 12, 7));
        timetable.setValidTo(LocalDate.of(2026, 12, 20));
        TimetableSlot slot = new TimetableSlot();
        slot.setTimetable(timetable);
        slot.setTeachingAssignmentId(UUID.randomUUID());
        slot.setDayOfWeek(DayOfWeek.TUESDAY);
        slot.setStartTime(LocalTime.of(8, 45));
        slot.setEndTime(LocalTime.of(10, 15));
        slot.setWeekPattern(WeekPattern.EVERY_WEEK);
        timetable.getSlots().add(slot);

        TimetableRepository timetables = mock(TimetableRepository.class);
        when(timetables.findById(any())).thenReturn(Optional.of(timetable));
        ParametrageDirectory parametrage = mock(ParametrageDirectory.class);
        when(parametrage.findAcademicPeriod(periodId)).thenReturn(Optional.of(new AcademicPeriodInfo(periodId, "S1",
                "Semestre 1", 1, LocalDate.of(2026, 12, 7), LocalDate.of(2026, 12, 20), UUID.randomUUID())));
        SessionOccurrenceRepository sessions = mock(SessionOccurrenceRepository.class);
        List<SessionOccurrence> created = new ArrayList<>();
        when(sessions.save(any())).thenAnswer(call -> {
            created.add(call.getArgument(0));
            return call.getArgument(0);
        });
        CalendarClosure holiday = new CalendarClosure();
        holiday.setLabel("Jour férié");
        holiday.setClosureType(ClosureType.PUBLIC_HOLIDAY);
        holiday.setStartDate(LocalDate.of(2026, 12, 8));
        holiday.setEndDate(LocalDate.of(2026, 12, 8));
        CalendarClosureRepository closures = mock(CalendarClosureRepository.class);
        when(closures.findAllByArchivedAtIsNullAndStartDateLessThanEqualAndEndDateGreaterThanEqual(any(), any()))
                .thenReturn(List.of(holiday));

        new TimetableService(timetables, mock(TimetableSlotRepository.class), sessions,
                mock(TimeSlotTemplateRepository.class), parametrage, mock(TeachingDirectory.class),
                mock(ApplicationEventPublisher.class), closures).publish(UUID.randomUUID(), null, null);

        assertThat(created).extracting(SessionOccurrence::getSessionDate).containsExactly(LocalDate.of(2026, 12, 15));
    }

    @Test
    void findsTheSessionsThatOverlapOnTheSameRoom() {
        UUID room = UUID.randomUUID();
        SessionOccurrence a = session(room, 8, 45, 10, 15);
        SessionOccurrence b = session(room, 9, 30, 11, 0);
        SessionOccurrence c = session(room, 10, 30, 12, 0);
        SessionOccurrence elsewhere = session(UUID.randomUUID(), 8, 45, 10, 15);

        List<Conflict> conflicts = SlotControlService.overlaps(List.of(a, b, c, elsewhere), ConflictKind.ROOM,
                SessionOccurrence::getRoomId);

        assertThat(conflicts).hasSize(2);
        assertThat(conflicts).extracting(Conflict::overlapMinutes).containsExactlyInAnyOrder(45L, 30L);
    }

    private static SessionOccurrence session(UUID room, int h1, int m1, int h2, int m2) {
        SessionOccurrence s = new SessionOccurrence();
        s.setRoomId(room);
        s.setSessionDate(LocalDate.of(2026, 12, 7));
        s.setStartTime(LocalTime.of(h1, m1));
        s.setEndTime(LocalTime.of(h2, m2));
        return s;
    }
}
