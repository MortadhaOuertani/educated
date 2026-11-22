package tn.tekup.educated.pedagogie.setup;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tn.tekup.educated.parametrage.api.ParametrageDirectory;
import tn.tekup.educated.parametrage.api.SchoolClassInfo;
import tn.tekup.educated.pedagogie.domain.EmploymentType;
import tn.tekup.educated.pedagogie.domain.MaterialType;
import tn.tekup.educated.pedagogie.domain.StudyPlan;
import tn.tekup.educated.pedagogie.domain.StudyPlanRepository;
import tn.tekup.educated.pedagogie.domain.StudyPlanStatus;
import tn.tekup.educated.pedagogie.domain.StudyPlanSubject;
import tn.tekup.educated.pedagogie.domain.Subject;
import tn.tekup.educated.pedagogie.domain.Teacher;
import tn.tekup.educated.pedagogie.domain.TeacherRepository;
import tn.tekup.educated.pedagogie.domain.TeachingAssignment;
import tn.tekup.educated.pedagogie.service.CatalogService;
import tn.tekup.educated.pedagogie.service.CatalogService.AssessmentData;
import tn.tekup.educated.pedagogie.service.CatalogService.PlanSubjectData;
import tn.tekup.educated.pedagogie.service.CatalogService.StudyPlanData;
import tn.tekup.educated.pedagogie.service.CatalogService.SubjectData;
import tn.tekup.educated.pedagogie.service.CatalogService.UnitData;
import tn.tekup.educated.pedagogie.service.CourseService;
import tn.tekup.educated.pedagogie.service.CourseService.HomeworkData;
import tn.tekup.educated.pedagogie.service.CourseService.MaterialData;
import tn.tekup.educated.pedagogie.service.TeachingService;
import tn.tekup.educated.pedagogie.service.TeachingService.TeacherData;
import tn.tekup.educated.shared.domain.AssessmentType;
import tn.tekup.educated.shared.domain.Gender;
import tn.tekup.educated.shared.domain.LocalizedText;
import tn.tekup.educated.shared.domain.Money;
import tn.tekup.educated.shared.domain.PersonInfo;
import tn.tekup.educated.shared.domain.SessionType;
import tn.tekup.educated.shared.files.FileStorage;
import tn.tekup.educated.shared.files.SamplePdf;
import tn.tekup.educated.shared.security.DemoDataUser;
import tn.tekup.educated.shared.security.EstablishmentDirectory;
import tn.tekup.educated.shared.tenant.TenantContext;

/**
 * Four more teachers, the rest of the fifth-year study plan, a fourth-year study plan, teaching assignments for the
 * three demo classes, course materials and homework. Runs once, after {@link PedagogieBootstrap}.
 */
@Component
@Order(36)
@ConditionalOnBooleanProperty("educated.bootstrap.demo-extras")
class PedagogieDemoData implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(PedagogieDemoData.class);

    private final EstablishmentDirectory establishments;
    private final TeacherRepository teachers;
    private final StudyPlanRepository studyPlans;
    private final CatalogService catalog;
    private final TeachingService teaching;
    private final CourseService courses;
    private final ParametrageDirectory parametrage;
    private final FileStorage files;
    private final TransactionTemplate tx;

    PedagogieDemoData(EstablishmentDirectory establishments, TeacherRepository teachers,
            StudyPlanRepository studyPlans, CatalogService catalog, TeachingService teaching, CourseService courses,
            ParametrageDirectory parametrage, FileStorage files, PlatformTransactionManager transactionManager) {
        this.establishments = establishments;
        this.teachers = teachers;
        this.studyPlans = studyPlans;
        this.catalog = catalog;
        this.teaching = teaching;
        this.courses = courses;
        this.parametrage = parametrage;
        this.files = files;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        establishments.allEstablishmentIds().stream().findFirst().ifPresent(establishmentId ->
                TenantContext.runAs(establishmentId, () -> DemoDataUser.runAs(DemoDataUser.ID, () -> {
                    tx.executeWithoutResult(status -> createExtras());
                    // Own transaction: a storage failure must not undo the rest of the demo data.
                    try {
                        tx.executeWithoutResult(status -> createMaterials());
                    } catch (RuntimeException e) {
                        log.warn("Demo course materials skipped: file storage is not reachable ({})", e.getMessage());
                    }
                })));
    }

    private void createExtras() {
        if (teachers.findByEmployeeNumber("DEMO-T-002").isPresent()) {
            return;
        }
        Teacher demo = teachers.findByEmployeeNumber(PedagogieBootstrap.DEMO_EMPLOYEE_NUMBER).orElse(null);
        StudyPlan fifthYearPlan = studyPlans.findByCode("DEMO-ING-5-S-GLSI-B-S1").orElse(null);
        var year = parametrage.currentAcademicYear().orElse(null);
        if (demo == null || fifthYearPlan == null || year == null) {
            return;
        }
        Map<String, SchoolClassInfo> classes = new HashMap<>();
        parametrage.schoolClassesOf(year.id()).forEach(c -> classes.put(c.code(), c));
        SchoolClassInfo classB = classes.get("ING-5-S-GLSI-B");
        SchoolClassInfo classA = classes.get("ING-5-S-GLSI-A");
        SchoolClassInfo class4 = classes.get("ING-4-S-INFO-A");
        if (classB == null || classA == null || class4 == null) {
            return;
        }

        Teacher amira = teacher("DEMO-T-002", "Amira", "Ben Salah", Gender.FEMALE, "MC", EmploymentType.PERMANENT);
        Teacher karim = teacher("DEMO-T-003", "Karim", "Trabelsi", Gender.MALE, "MA", EmploymentType.PERMANENT);
        Teacher sonia = teacher("DEMO-T-004", "Sonia", "Gharbi", Gender.FEMALE, "AS", EmploymentType.CONTRACT);
        Teacher mehdi = teacher("DEMO-T-005", "Mehdi", "Jaziri", Gender.MALE, "ING", EmploymentType.VISITING);

        Subject bigData = subject("GL-BIGDATA", "Big Data et analytique", "2", 4);
        Subject security = subject("GL-SECU", "Sécurité des systèmes d'information", "1.5", 3);
        Subject english = subject("LANG-EN", "Anglais professionnel", "1", 2);
        Subject databases = subject("INF-BDA", "Bases de données avancées", "2", 4);
        Subject networks = subject("INF-RES", "Réseaux informatiques", "1.5", 3);
        Subject web = subject("INF-WEB", "Développement web", "1.5", 3);
        Subject communication = subject("TC-COM", "Techniques de communication", "1", 2);

        List<AssessmentData> examAndTest = List.of(
                new AssessmentData(AssessmentType.EXAM, new BigDecimal("60"), null),
                new AssessmentData(AssessmentType.TEST, new BigDecimal("40"), null));
        List<AssessmentData> projectAndTest = List.of(
                new AssessmentData(AssessmentType.PROJECT, new BigDecimal("50"), null),
                new AssessmentData(AssessmentType.TEST, new BigDecimal("50"), null));

        catalog.addUnit(fifthYearPlan.getId(), new UnitData("UE-DATA", LocalizedText.of("Données et sécurité"),
                new BigDecimal("3.5"), 7, List.of(
                        new PlanSubjectData(bigData.getId(), null, null, 21, 0, 0, 0, examAndTest),
                        new PlanSubjectData(security.getId(), null, null, 21, 0, 0, 0, examAndTest))));
        catalog.addUnit(fifthYearPlan.getId(), new UnitData("UE-TRANS", LocalizedText.of("Unité transversale"),
                new BigDecimal("1"), 2, List.of(
                        new PlanSubjectData(english.getId(), null, null, 0, 21, 0, 0, projectAndTest))));

        StudyPlan fourthYearPlan = catalog.createStudyPlan(new StudyPlanData("DEMO-ING-4-S-INFO-A-S1", null,
                class4.studyLevelId(), 1, List.of(
                        new UnitData("UE-INFO", LocalizedText.of("Informatique fondamentale"), new BigDecimal("5"), 10,
                                List.of(new PlanSubjectData(databases.getId(), null, null, 21, 0, 0, 0, examAndTest),
                                        new PlanSubjectData(networks.getId(), null, null, 21, 0, 0, 0, examAndTest),
                                        new PlanSubjectData(web.getId(), null, null, 0, 0, 21, 0, projectAndTest))),
                        new UnitData("UE-TRANS", LocalizedText.of("Unité transversale"), new BigDecimal("1"), 2,
                                List.of(new PlanSubjectData(communication.getId(), null, null, 0, 21, 0, 0,
                                        projectAndTest))))));
        catalog.changeStatus(fourthYearPlan.getId(), StudyPlanStatus.ACTIVE);

        Map<String, StudyPlanSubject> fifth = planSubjects(fifthYearPlan);
        Map<String, StudyPlanSubject> fourth = planSubjects(fourthYearPlan);

        // Class B already has architecture and Jakarta EE (demo teacher) from the base demo data.
        assign(fifth, "GL-BIGDATA", classB, SessionType.LECTURE, amira);
        assign(fifth, "GL-SECU", classB, SessionType.LECTURE, karim);
        assign(fifth, "LANG-EN", classB, SessionType.TUTORIAL, sonia);
        assign(fifth, "GL-ARCHI", classA, SessionType.LECTURE, demo);
        assign(fifth, "GL-JEE", classA, SessionType.LAB, mehdi);
        assign(fifth, "GL-BIGDATA", classA, SessionType.LECTURE, amira);
        assign(fifth, "GL-SECU", classA, SessionType.LECTURE, karim);
        assign(fifth, "LANG-EN", classA, SessionType.TUTORIAL, sonia);
        assign(fourth, "INF-BDA", class4, SessionType.LECTURE, amira);
        assign(fourth, "INF-RES", class4, SessionType.LECTURE, mehdi);
        TeachingAssignment web4 = assign(fourth, "INF-WEB", class4, SessionType.LAB, demo);
        assign(fourth, "TC-COM", class4, SessionType.TUTORIAL, sonia);

        TeachingAssignment archiB = teaching.assignmentsOfTeacher(demo.getId()).stream()
                .filter(a -> a.getSchoolClassId().equals(classB.id())
                        && "GL-ARCHI".equals(a.getStudyPlanSubject().getSubject().getCode()))
                .findFirst().orElseThrow();
        TeachingAssignment jeeB = teaching.assignmentsOfTeacher(demo.getId()).stream()
                .filter(a -> a.getSchoolClassId().equals(classB.id())
                        && "GL-JEE".equals(a.getStudyPlanSubject().getSubject().getCode()))
                .findFirst().orElseThrow();

        courses.giveHomework(archiB, new HomeworkData("Étude de cas : architecture hexagonale",
                "Rédiger deux pages sur le découpage en ports et adaptateurs du projet fil rouge.",
                LocalDate.of(2026, 11, 16), LocalDate.of(2026, 11, 30), null));
        courses.giveHomework(jeeB, new HomeworkData("TP 4 : API REST avec Jakarta EE",
                "Terminer les ressources /etudiants et /classes et pousser le code sur le dépôt du groupe.",
                LocalDate.of(2026, 11, 18), LocalDate.of(2026, 11, 25), null));
        courses.giveHomework(web4, new HomeworkData("Mini-projet : page de connexion accessible",
                "Formulaire avec messages d'erreur clairs et navigation au clavier.",
                LocalDate.of(2026, 11, 12), LocalDate.of(2026, 12, 3), null));

    }

    /** Course materials (small PDFs) for the demo teacher's classes, once. */
    private void createMaterials() {
        Teacher demo = teachers.findByEmployeeNumber(PedagogieBootstrap.DEMO_EMPLOYEE_NUMBER).orElse(null);
        if (demo == null) {
            return;
        }
        List<TeachingAssignment> mine = teaching.assignmentsOfTeacher(demo.getId());
        boolean alreadyDone = mine.stream().anyMatch(a -> !courses.materialsOf(a.getId()).isEmpty());
        if (alreadyDone || mine.size() < 4) {
            return;
        }
        for (TeachingAssignment assignment : mine) {
            String code = assignment.getStudyPlanSubject().getSubject().getCode();
            switch (code) {
                case "GL-ARCHI" -> {
                    material(assignment, "Chapitre 1 : principes d'architecture", MaterialType.COURSE, "archi-ch1.pdf");
                    material(assignment, "Chapitre 2 : styles d'architecture", MaterialType.COURSE, "archi-ch2.pdf");
                    material(assignment, "Sujet du DS de novembre", MaterialType.SUPERVISED_TEST, "archi-ds.pdf");
                }
                case "GL-JEE" -> material(assignment, "TP 4 : énoncé", MaterialType.LAB, "jee-tp4.pdf");
                case "INF-WEB" -> material(assignment, "Cours 3 : formulaires et accessibilité", MaterialType.COURSE,
                        "web-cours-3.pdf");
                default -> {
                }
            }
        }
    }

    private Teacher teacher(String number, String firstName, String lastName, Gender gender, String grade,
            EmploymentType type) {
        String email = (firstName + "." + lastName).toLowerCase().replace(' ', '-') + "@educated.local";
        var person = new PersonInfo(firstName, lastName, null, null, gender, null, null, "Tunisienne", null, null,
                email, null, null, null, null);
        return teaching.createTeacher(new TeacherData(person, number, grade, type, LocalDate.of(2018, 9, 1),
                Money.tnd(new BigDecimal(type == EmploymentType.VISITING ? "60" : "45")), 192, 18));
    }

    private Subject subject(String code, String name, String coefficient, int credits) {
        return catalog.createSubject(new SubjectData(code, LocalizedText.of(name), null, null,
                new BigDecimal(coefficient), credits));
    }

    private static Map<String, StudyPlanSubject> planSubjects(StudyPlan plan) {
        Map<String, StudyPlanSubject> byCode = new HashMap<>();
        plan.getUnits().forEach(unit -> unit.getSubjects()
                .forEach(subject -> byCode.put(subject.getSubject().getCode(), subject)));
        return byCode;
    }

    private TeachingAssignment assign(Map<String, StudyPlanSubject> plan, String subjectCode,
            SchoolClassInfo schoolClass, SessionType type, Teacher teacher) {
        return teaching.createAssignment(plan.get(subjectCode).getId(), schoolClass.id(), type, 21, teacher.getId());
    }

    private void material(TeachingAssignment assignment, String title, MaterialType type, String fileName) {
        UUID fileId = SamplePdf.store(files, fileName, title);
        courses.addMaterial(assignment, new MaterialData(title, type, null, fileId, true));
    }
}
