package tn.tekup.educated.emploidutemps.setup;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tn.tekup.educated.emploidutemps.domain.OccurrenceStatus;
import tn.tekup.educated.emploidutemps.domain.SessionOccurrence;
import tn.tekup.educated.emploidutemps.domain.Timetable;
import tn.tekup.educated.emploidutemps.domain.TimetableRepository;
import tn.tekup.educated.emploidutemps.domain.WeekPattern;
import tn.tekup.educated.emploidutemps.service.TimetableService;
import tn.tekup.educated.emploidutemps.service.TimetableService.SlotData;
import tn.tekup.educated.parametrage.api.ParametrageDirectory;
import tn.tekup.educated.parametrage.api.RoomInfo;
import tn.tekup.educated.parametrage.api.SchoolClassInfo;
import tn.tekup.educated.pedagogie.api.TeachingAssignmentInfo;
import tn.tekup.educated.pedagogie.api.TeachingDirectory;
import tn.tekup.educated.shared.domain.SessionType;
import tn.tekup.educated.shared.security.DemoDataUser;
import tn.tekup.educated.shared.security.EstablishmentDirectory;
import tn.tekup.educated.shared.tenant.TenantContext;

/**
 * Published first-semester timetables for the three demo classes, with every subject once a week. Runs after
 * {@link EmploiDuTempsBootstrap}, which creates the time slots and leaves the demo timetables to this class.
 */
@Component
@Order(46)
@ConditionalOnBooleanProperty("educated.bootstrap.demo-extras")
class EmploiDuTempsDemoData implements ApplicationRunner {

    private static final List<DayOfWeek> DAYS = List.of(DayOfWeek.MONDAY, DayOfWeek.TUESDAY, DayOfWeek.WEDNESDAY,
            DayOfWeek.THURSDAY, DayOfWeek.FRIDAY);
    private static final List<String> SLOTS = List.of("S1", "S2", "S3", "S4");
    private static final List<String> CLASS_CODES = List.of("ING-5-S-GLSI-B", "ING-5-S-GLSI-A", "ING-4-S-INFO-A");
    private static final List<String> HOME_ROOMS = List.of("B-213", "B-214", "B-215");

    private final EstablishmentDirectory establishments;
    private final TimetableRepository timetables;
    private final TimetableService timetableService;
    private final ParametrageDirectory parametrage;
    private final TeachingDirectory teaching;
    private final TransactionTemplate tx;

    EmploiDuTempsDemoData(EstablishmentDirectory establishments, TimetableRepository timetables,
            TimetableService timetableService, ParametrageDirectory parametrage, TeachingDirectory teaching,
            PlatformTransactionManager transactionManager) {
        this.establishments = establishments;
        this.timetables = timetables;
        this.timetableService = timetableService;
        this.parametrage = parametrage;
        this.teaching = teaching;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        establishments.allEstablishmentIds().stream().findFirst().ifPresent(establishmentId ->
                TenantContext.runAs(establishmentId, () -> DemoDataUser.runAs(DemoDataUser.ID, () ->
                        tx.executeWithoutResult(status -> createTimetables()))));
    }

    private void createTimetables() {
        var year = parametrage.currentAcademicYear().orElse(null);
        if (year == null) {
            return;
        }
        var firstPeriod = parametrage.periodsOf(year.id()).stream().findFirst().orElse(null);
        List<SchoolClassInfo> classes = parametrage.schoolClassesOf(year.id());
        UUID lab = roomId("LAB-1");
        // Teacher and room bookings already made, as "day/slot/id" keys, so slots never clash.
        Set<String> booked = new HashSet<>();
        for (int i = 0; i < CLASS_CODES.size(); i++) {
            String code = CLASS_CODES.get(i);
            SchoolClassInfo schoolClass = classes.stream().filter(c -> code.equals(c.code())).findFirst().orElse(null);
            if (firstPeriod == null || schoolClass == null
                    || !timetables.findAllBySchoolClassIdOrderByCreatedAtDesc(schoolClass.id()).isEmpty()) {
                continue;
            }
            List<TeachingAssignmentInfo> assignments = teaching.assignmentsOfClass(schoolClass.id());
            if (assignments.isEmpty()) {
                continue;
            }
            UUID homeRoom = roomId(HOME_ROOMS.get(i));
            Timetable timetable = timetableService.create(schoolClass.id(), firstPeriod.id(), null);
            for (int a = 0; a < assignments.size(); a++) {
                TeachingAssignmentInfo assignment = assignments.get(a);
                UUID room = assignment.sessionType() == SessionType.LAB ? lab : homeRoom;
                // One session a day for the class; the first free slot of that day for the teacher and room.
                DayOfWeek day = DAYS.get((a + i) % DAYS.size());
                for (String slot : SLOTS) {
                    String teacherKey = day + "/" + slot + "/" + assignment.teacherId();
                    String roomKey = day + "/" + slot + "/" + room;
                    if (booked.contains(teacherKey) || booked.contains(roomKey)) {
                        continue;
                    }
                    timetableService.addSlot(timetable.getId(), new SlotData(assignment.id(), room, day, null, null,
                            WeekPattern.EVERY_WEEK, slot));
                    booked.add(teacherKey);
                    booked.add(roomKey);
                    break;
                }
            }
            timetableService.publish(timetable.getId());
            if (i == 0) {
                cancelOneSessionNextWeek(schoolClass.id());
            }
        }
    }

    /** A cancelled session next week, so the student timetable shows how a cancellation looks. */
    private void cancelOneSessionNextWeek(UUID schoolClassId) {
        LocalDate nextMonday = LocalDate.now().plusWeeks(1).with(DayOfWeek.MONDAY);
        timetableService.sessionsOfClass(schoolClassId, nextMonday, nextMonday.plusDays(4)).stream()
                .filter(session -> session.getStatus() == OccurrenceStatus.SCHEDULED)
                .skip(2)
                .findFirst()
                .map(SessionOccurrence::getId)
                .ifPresent(id -> timetableService.cancelSession(id, "Enseignant en mission : séance reportée"));
    }

    private UUID roomId(String code) {
        return parametrage.rooms().stream().filter(r -> code.equals(r.code())).findFirst().map(RoomInfo::id)
                .orElse(null);
    }
}
