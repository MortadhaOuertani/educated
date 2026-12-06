package tn.tekup.unitek.pedagogie.setup;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.parametrage.api.SchoolClassInfo;
import tn.tekup.unitek.pedagogie.domain.EmploymentType;
import tn.tekup.unitek.pedagogie.domain.StudyPlan;
import tn.tekup.unitek.pedagogie.domain.StudyPlanStatus;
import tn.tekup.unitek.pedagogie.domain.StudyPlanSubject;
import tn.tekup.unitek.pedagogie.domain.Subject;
import tn.tekup.unitek.pedagogie.domain.Teacher;
import tn.tekup.unitek.pedagogie.domain.TeacherGradeRepository;
import tn.tekup.unitek.pedagogie.domain.TeacherRepository;
import tn.tekup.unitek.pedagogie.service.CatalogService;
import tn.tekup.unitek.pedagogie.service.CatalogService.AssessmentData;
import tn.tekup.unitek.pedagogie.service.CatalogService.PlanSubjectData;
import tn.tekup.unitek.pedagogie.service.CatalogService.StudyPlanData;
import tn.tekup.unitek.pedagogie.service.CatalogService.SubjectData;
import tn.tekup.unitek.pedagogie.service.CatalogService.UnitData;
import tn.tekup.unitek.pedagogie.service.TeachingService;
import tn.tekup.unitek.pedagogie.service.TeachingService.TeacherData;
import tn.tekup.unitek.shared.UnitekProperties;
import tn.tekup.unitek.shared.domain.AssessmentType;
import tn.tekup.unitek.shared.domain.Gender;
import tn.tekup.unitek.shared.domain.LocalizedText;
import tn.tekup.unitek.shared.domain.Money;
import tn.tekup.unitek.shared.domain.PersonInfo;
import tn.tekup.unitek.shared.domain.SessionType;
import tn.tekup.unitek.shared.security.EstablishmentDirectory;
import tn.tekup.unitek.shared.tenant.TenantContext;

/** Teacher grades every establishment needs and, in development, a demo teacher who teaches the demo class. */
@Component
@Order(35)
class PedagogieBootstrap implements ApplicationRunner {

    /** The demo class created by the parametrage bootstrap. */
    static final String DEMO_CLASS_CODE = "ING-5-S-GLSI-B";

    static final String DEMO_EMPLOYEE_NUMBER = "DEMO-T-001";

    private static final List<String[]> GRADES = List.of(
            new String[] {"PROF", "Professeur"}, new String[] {"MC", "Maître de conférences"},
            new String[] {"MA", "Maître assistant"}, new String[] {"AS", "Assistant"},
            new String[] {"ING", "Ingénieur"}, new String[] {"EXP", "Expert"});

    private final EstablishmentDirectory establishments;
    private final TeacherGradeRepository grades;
    private final TeacherRepository teachers;
    private final CatalogService catalog;
    private final TeachingService teaching;
    private final ParametrageDirectory parametrage;
    private final boolean demoData;
    private final TransactionTemplate tx;

    PedagogieBootstrap(EstablishmentDirectory establishments, TeacherGradeRepository grades,
            TeacherRepository teachers, CatalogService catalog, TeachingService teaching,
            ParametrageDirectory parametrage, UnitekProperties properties,
            PlatformTransactionManager transactionManager) {
        this.establishments = establishments;
        this.grades = grades;
        this.teachers = teachers;
        this.catalog = catalog;
        this.teaching = teaching;
        this.parametrage = parametrage;
        this.demoData = properties.bootstrap().demoData();
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        for (var establishmentId : establishments.allEstablishmentIds()) {
            TenantContext.runAs(establishmentId, () -> tx.executeWithoutResult(status -> {
                for (String[] grade : GRADES) {
                    if (grades.findByCode(grade[0]).isEmpty()) {
                        catalog.createGrade(grade[0], LocalizedText.of(grade[1]));
                    }
                    if (demoData) {
                        grades.findByCode(grade[0]).filter(g -> g.getHourlyRate() == null)
                                .ifPresent(g -> catalog.updateGrade(g.getId(), g.getCode(), g.getLabel(),
                                        demoPrices(grade[0])));
                    }
                }
                if (demoData && teachers.findByEmployeeNumber(DEMO_EMPLOYEE_NUMBER).isEmpty()) {
                    parametrage.currentAcademicYear()
                            .flatMap(year -> parametrage.schoolClassesOf(year.id()).stream()
                        .filter(schoolClass -> DEMO_CLASS_CODE.equals(schoolClass.code())).findFirst())
                            .ifPresent(this::createDemoTeaching);
                }
            }));
        }
    }

    /**
     * Demo prices of a grade, in TND, close to Tek-Up's contracts: day and evening hour, PFE student, invigilation
     * hour by day and evening, jury seat and rapporteur; 12 PFE students included for a permanent teacher.
     */
    private static CatalogService.GradeTerms demoPrices(String code) {
        int day = switch (code) {
            case "PROF" -> 60;
            case "MC" -> 55;
            case "ING", "EXP" -> 50;
            case "AS" -> 40;
            default -> 45;
        };
        return new CatalogService.GradeTerms(BigDecimal.valueOf(day), BigDecimal.valueOf(day + 10),
                new BigDecimal("350"), 12, "ING".equals(code) ? 294 : 192, new BigDecimal("25"), new BigDecimal("30"),
                new BigDecimal("25"), new BigDecimal("100"));
    }

    /** Two subjects of the demo class's study plan, both taught by the demo teacher. */
    private void createDemoTeaching(SchoolClassInfo schoolClass) {
        Subject architecture = catalog.createSubject(new SubjectData("GL-ARCHI", LocalizedText.of("Architecture logicielle"),
                null, null, new BigDecimal("2"), 4));
        Subject jee = catalog.createSubject(new SubjectData("GL-JEE", LocalizedText.of("Développement Jakarta EE"),
                null, null, new BigDecimal("1.5"), 3));
        List<AssessmentData> examAndTest = List.of(
                new AssessmentData(AssessmentType.EXAM, new BigDecimal("60"), null),
                new AssessmentData(AssessmentType.TEST, new BigDecimal("40"), null));
        StudyPlan plan = catalog.createStudyPlan(new StudyPlanData("DEMO-" + schoolClass.code() + "-S1", null,
                schoolClass.studyLevelId(), 1, schoolClass.academicYearId(), List.of(new UnitData("UE-GL", LocalizedText.of("Génie logiciel"),
                        new BigDecimal("3.5"), 7, List.of(
                                new PlanSubjectData(architecture.getId(), null, null, 21, 0, 0, 0, examAndTest),
                                new PlanSubjectData(jee.getId(), null, null, 0, 0, 21, 0, examAndTest))))));
        catalog.changeStatus(plan.getId(), StudyPlanStatus.ACTIVE);

        var person = new PersonInfo("Demo", "Teacher", null, null, Gender.FEMALE, LocalDate.of(1985, 3, 2), null, null,
                null, null, "teacher@unitek.local", null, null, null, null);
        Teacher teacher = teaching.createTeacher(new TeacherData(person, DEMO_EMPLOYEE_NUMBER, "MA",
                EmploymentType.PERMANENT, LocalDate.of(2015, 9, 1), Money.tnd(new BigDecimal("45")), 192, 18));
        List<StudyPlanSubject> planSubjects = plan.getUnits().getFirst().getSubjects();
        teaching.createAssignment(planSubjects.get(0).getId(), schoolClass.id(), SessionType.LECTURE, 21, teacher.getId());
        teaching.createAssignment(planSubjects.get(1).getId(), schoolClass.id(), SessionType.LAB, 21, teacher.getId());
    }
}
