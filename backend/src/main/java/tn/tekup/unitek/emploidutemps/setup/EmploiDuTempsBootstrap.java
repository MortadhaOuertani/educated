package tn.tekup.unitek.emploidutemps.setup;

import java.time.DayOfWeek;
import java.time.LocalTime;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import java.util.Map;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tn.tekup.unitek.emploidutemps.domain.TimeSlotTemplate;
import tn.tekup.unitek.emploidutemps.domain.TimeSlotTemplateRepository;
import tn.tekup.unitek.emploidutemps.domain.TimeSlotType;
import tn.tekup.unitek.emploidutemps.domain.Timetable;
import tn.tekup.unitek.emploidutemps.domain.TimetableRepository;
import tn.tekup.unitek.emploidutemps.domain.WeekPattern;
import tn.tekup.unitek.emploidutemps.service.TimetableService;
import tn.tekup.unitek.emploidutemps.service.TimetableService.SlotData;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.parametrage.api.RoomInfo;
import tn.tekup.unitek.parametrage.api.SchoolClassInfo;
import tn.tekup.unitek.pedagogie.api.TeachingAssignmentInfo;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;
import tn.tekup.unitek.shared.UnitekProperties;
import tn.tekup.unitek.shared.security.EstablishmentDirectory;
import tn.tekup.unitek.shared.tenant.TenantContext;

/** The standard time slots and, in development, a published first-semester timetable for the demo class. */
@Component
@Order(45)
class EmploiDuTempsBootstrap implements ApplicationRunner {

    /** The demo class created by the parametrage bootstrap. */
    static final String DEMO_CLASS_CODE = "ING-5-S-GLSI-B";

    /** Day slots (cours du jour) then evening slots (cours du jour aménagé). */
    private static final List<String[]> TIME_SLOTS = List.of(
            new String[] {"S1", "08:45", "10:15", "DAY"}, new String[] {"S2", "10:30", "12:00", "DAY"},
            new String[] {"S3", "12:45", "14:15", "DAY"}, new String[] {"S4", "14:30", "16:00", "DAY"},
            new String[] {"S5", "18:00", "19:30", "EVENING"}, new String[] {"S6", "19:45", "21:15", "EVENING"});

    /** Defaults of earlier versions: a slot still at these times is moved to the new defaults above. */
    private static final Map<String, String> OLD_DEFAULTS = Map.of("S1", "08:30-10:00", "S2", "10:15-11:45",
            "S3", "12:00-13:30", "S4", "14:00-15:30", "S5", "15:45-17:15");

    private final EstablishmentDirectory establishments;
    private final TimeSlotTemplateRepository timeSlots;
    private final TimetableRepository timetables;
    private final TimetableService timetableService;
    private final ParametrageDirectory parametrage;
    private final TeachingDirectory teaching;
    private final boolean demoData;
    private final boolean demoExtras;
    private final TransactionTemplate tx;

    EmploiDuTempsBootstrap(EstablishmentDirectory establishments, TimeSlotTemplateRepository timeSlots,
            TimetableRepository timetables, TimetableService timetableService, ParametrageDirectory parametrage,
            TeachingDirectory teaching, UnitekProperties properties,
            @Value("${unitek.bootstrap.demo-extras:false}") boolean demoExtras,
            PlatformTransactionManager transactionManager) {
        this.establishments = establishments;
        this.timeSlots = timeSlots;
        this.timetables = timetables;
        this.timetableService = timetableService;
        this.parametrage = parametrage;
        this.teaching = teaching;
        this.demoData = properties.bootstrap().demoData();
        this.demoExtras = demoExtras;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        for (var establishmentId : establishments.allEstablishmentIds()) {
            TenantContext.runAs(establishmentId, () -> tx.executeWithoutResult(status -> {
                for (int i = 0; i < TIME_SLOTS.size(); i++) {
                    String[] slot = TIME_SLOTS.get(i);
                    TimeSlotTemplate existing = timeSlots.findByCode(slot[0]).orElse(null);
                    boolean oldDefault = existing != null && (existing.getStartTime() + "-" + existing.getEndTime())
                            .equals(OLD_DEFAULTS.get(slot[0]));
                    if (existing == null || oldDefault) {
                        TimeSlotTemplate template = existing != null ? existing : new TimeSlotTemplate();
                        template.setCode(slot[0]);
                        template.setStartTime(LocalTime.parse(slot[1]));
                        template.setEndTime(LocalTime.parse(slot[2]));
                        template.setSlotType(TimeSlotType.valueOf(slot[3]));
                        template.setOrderIndex(i + 1);
                        timeSlots.save(template);
                    }
                }
                // With the demo extras on, EmploiDuTempsDemoData builds the full timetables of every demo class.
                if (demoData && !demoExtras) {
                    parametrage.currentAcademicYear()
                            .flatMap(year -> parametrage.schoolClassesOf(year.id()).stream()
                        .filter(schoolClass -> DEMO_CLASS_CODE.equals(schoolClass.code())).findFirst())
                            .filter(schoolClass -> timetables.findAllBySchoolClassIdOrderByCreatedAtDesc(
                                    schoolClass.id()).isEmpty())
                            .ifPresent(this::createDemoTimetable);
                }
            }));
        }
    }

    /** Monday morning: the lecture; Wednesday midday: the lab. Both in the demo room. */
    private void createDemoTimetable(SchoolClassInfo schoolClass) {
        List<TeachingAssignmentInfo> assignments = teaching.assignmentsOfClass(schoolClass.id());
        if (assignments.size() < 2) {
            return;
        }
        var firstPeriod = parametrage.periodsOf(schoolClass.academicYearId()).stream().findFirst();
        if (firstPeriod.isEmpty()) {
            return;
        }
        var room = parametrage.rooms().stream().filter(r -> "B-213".equals(r.code())).findFirst().map(RoomInfo::id)
                .orElse(null);
        Timetable timetable = timetableService.create(schoolClass.id(), firstPeriod.get().id(), null);
        timetableService.addSlot(timetable.getId(), new SlotData(assignments.get(0).id(), room, DayOfWeek.MONDAY,
                null, null, WeekPattern.EVERY_WEEK, "S1"));
        timetableService.addSlot(timetable.getId(), new SlotData(assignments.get(1).id(), room, DayOfWeek.WEDNESDAY,
                null, null, WeekPattern.EVERY_WEEK, "S3"));
        timetableService.publish(timetable.getId(), null, null);
    }
}
