package tn.tekup.educated.parametrage.setup;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tn.tekup.educated.parametrage.domain.AcademicYear;
import tn.tekup.educated.parametrage.domain.Building;
import tn.tekup.educated.parametrage.domain.BuildingRepository;
import tn.tekup.educated.parametrage.domain.Room;
import tn.tekup.educated.parametrage.domain.RoomRepository;
import tn.tekup.educated.parametrage.domain.RoomType;
import tn.tekup.educated.parametrage.domain.Site;
import tn.tekup.educated.parametrage.domain.SiteRepository;
import tn.tekup.educated.parametrage.domain.StudyLevel;
import tn.tekup.educated.parametrage.domain.StudyRhythm;
import tn.tekup.educated.parametrage.domain.FeatureToggleRepository;
import tn.tekup.educated.parametrage.domain.Portal;
import tn.tekup.educated.parametrage.service.AcademicYearService;
import tn.tekup.educated.parametrage.service.StructureService;
import tn.tekup.educated.shared.security.EstablishmentDirectory;
import tn.tekup.educated.shared.tenant.TenantContext;

/**
 * Extra demo structure so every screen has something to show: four more rooms, a fourth-year level and two more
 * classes (three classes in total). Runs once, after {@link ParametrageBootstrap}.
 */
@Component
@Order(11)
@ConditionalOnBooleanProperty("educated.bootstrap.demo-extras")
class ParametrageDemoData implements ApplicationRunner {

    static final String SECOND_CLASS = "ING-5-S-GLSI-A";
    static final String FOURTH_YEAR_CLASS = "ING-4-S-INFO-A";

    private final EstablishmentDirectory establishments;
    private final AcademicYearService academicYears;
    private final StructureService structure;
    private final SiteRepository sites;
    private final BuildingRepository buildings;
    private final RoomRepository rooms;
    private final FeatureToggleRepository featureToggles;
    private final TransactionTemplate tx;

    ParametrageDemoData(EstablishmentDirectory establishments, AcademicYearService academicYears,
            StructureService structure, SiteRepository sites, BuildingRepository buildings, RoomRepository rooms,
            FeatureToggleRepository featureToggles, PlatformTransactionManager transactionManager) {
        this.establishments = establishments;
        this.academicYears = academicYears;
        this.structure = structure;
        this.sites = sites;
        this.buildings = buildings;
        this.rooms = rooms;
        this.featureToggles = featureToggles;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        establishments.allEstablishmentIds().stream().findFirst().ifPresent(establishmentId ->
                TenantContext.runAs(establishmentId, () -> tx.executeWithoutResult(status -> createExtras())));
    }

    private void createExtras() {
        AcademicYear year = academicYears.list().stream().filter(y -> "2026-2027".equals(y.getCode())).findFirst()
                .orElse(null);
        if (year == null) {
            return;
        }
        boolean alreadyDone = structure.schoolClasses(year.getId(), null).stream()
                .anyMatch(c -> SECOND_CLASS.equals(c.getCode()));
        if (alreadyDone) {
            return;
        }
        Site campus = sites.findAllByOrderByCode().getFirst();
        Building building = buildings.findAll().getFirst();
        addRoom("B-214", "Salle B-214", 40, RoomType.CLASSROOM, building);
        addRoom("B-215", "Salle B-215", 35, RoomType.CLASSROOM, building);
        addRoom("LAB-1", "Laboratoire informatique 1", 30, RoomType.LAB, building);
        addRoom("AMPHI-A", "Amphithéâtre A", 120, RoomType.AMPHITHEATRE, building);

        StudyLevel fifthYear = structure.studyLevels().stream().filter(l -> "ING-5-S-GLSI".equals(l.getCode()))
                .findFirst().orElseThrow();
        var program = structure.programs().stream().filter(p -> "INFO".equals(p.getCode())).findFirst().orElseThrow();
        var cycle = structure.cycles().stream().filter(c -> "ING".equals(c.getCode())).findFirst().orElseThrow();
        StudyLevel fourthYear = structure.createStudyLevel("ING-4-S-INFO",
                "Deuxième année du cycle d'ingénieur informatique", 4, StudyRhythm.EVENING, program.getId(),
                cycle.getId(), null);

        structure.createSchoolClass(SECOND_CLASS, "ING-5-S-GLSI groupe A", 40, fifthYear.getId(), year.getId(),
                campus.getId());
        structure.createSchoolClass(FOURTH_YEAR_CLASS, "ING-4-S-INFO groupe A", 35, fourthYear.getId(), year.getId(),
                campus.getId());

        // The demo shows the payments page; the base data keeps it switched off like the current portal.
        featureToggles.findByFeatureKeyAndPortal("student.payments", Portal.STUDENT)
                .ifPresent(toggle -> toggle.setEnabled(true));
    }

    private void addRoom(String code, String name, int capacity, RoomType type, Building building) {
        Room room = new Room();
        room.setCode(code);
        room.setName(name);
        room.setCapacity(capacity);
        room.setRoomType(type);
        room.setActive(true);
        room.setBuilding(building);
        rooms.save(room);
    }
}
