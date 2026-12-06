package tn.tekup.unitek.stages.setup;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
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
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.parametrage.api.RoomInfo;
import tn.tekup.unitek.pedagogie.api.TeacherInfo;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;
import tn.tekup.unitek.scolarite.api.StudentDirectory;
import tn.tekup.unitek.shared.domain.Address;
import tn.tekup.unitek.shared.files.FileStorage;
import tn.tekup.unitek.shared.files.SamplePdf;
import tn.tekup.unitek.shared.security.DemoDataUser;
import tn.tekup.unitek.shared.security.EstablishmentDirectory;
import tn.tekup.unitek.shared.tenant.TenantContext;
import tn.tekup.unitek.stages.domain.Company;
import tn.tekup.unitek.stages.domain.DefenseSession;
import tn.tekup.unitek.stages.domain.Internship;
import tn.tekup.unitek.stages.domain.InternshipDocumentType;
import tn.tekup.unitek.stages.domain.InternshipNature;
import tn.tekup.unitek.stages.domain.InternshipNatureRepository;
import tn.tekup.unitek.stages.domain.InternshipRepository;
import tn.tekup.unitek.stages.domain.Jury;
import tn.tekup.unitek.stages.domain.JuryRole;
import tn.tekup.unitek.stages.service.DefenseService;
import tn.tekup.unitek.stages.service.DefenseService.MemberData;
import tn.tekup.unitek.stages.service.DefenseService.SessionData;
import tn.tekup.unitek.stages.service.InternshipService;
import tn.tekup.unitek.stages.service.InternshipService.CompanyData;
import tn.tekup.unitek.stages.service.InternshipService.InternshipData;
import tn.tekup.unitek.stages.service.InternshipService.SupervisorData;

/**
 * Host companies, two defense sessions with their juries and fifth-year internships at every step: waiting for
 * approval, approved (the demo student), defense requested, authorized by the supervisor, authorized to defend,
 * defended with a published grade, and refused. The demo teacher supervises several and sits on both juries.
 */
@Component
@Order(66)
@ConditionalOnBooleanProperty("unitek.bootstrap.demo-extras")
class StagesDemoData implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(StagesDemoData.class);

    private final EstablishmentDirectory establishments;
    private final InternshipRepository internships;
    private final InternshipNatureRepository natures;
    private final InternshipService internshipService;
    private final DefenseService defenses;
    private final ParametrageDirectory parametrage;
    private final TeachingDirectory teaching;
    private final StudentDirectory students;
    private final FileStorage files;
    private final TransactionTemplate tx;

    StagesDemoData(EstablishmentDirectory establishments, InternshipRepository internships,
            InternshipNatureRepository natures, InternshipService internshipService, DefenseService defenses,
            ParametrageDirectory parametrage, TeachingDirectory teaching, StudentDirectory students, FileStorage files,
            PlatformTransactionManager transactionManager) {
        this.establishments = establishments;
        this.internships = internships;
        this.natures = natures;
        this.internshipService = internshipService;
        this.defenses = defenses;
        this.parametrage = parametrage;
        this.teaching = teaching;
        this.students = students;
        this.files = files;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        establishments.allEstablishmentIds().stream().findFirst().ifPresent(establishmentId ->
                TenantContext.runAs(establishmentId, () -> DemoDataUser.runAs(DemoDataUser.ID, () -> {
                    if (!tx.execute(status -> internships.findAllByOrderByCreatedAtDesc().isEmpty())) {
                        return;
                    }
                    // Reports are stored first, in their own transaction: without file storage the steps that need
                    // a report are skipped but the rest of the demo internships are still created.
                    List<UUID> reports = null;
                    try {
                        reports = tx.execute(status -> List.of(
                                SamplePdf.store(files, "rapport-pfe-1.pdf", "Rapport de PFE"),
                                SamplePdf.store(files, "rapport-pfe-2.pdf", "Rapport de PFE"),
                                SamplePdf.store(files, "rapport-pfe-3.pdf", "Rapport de PFE"),
                                SamplePdf.store(files, "rapport-pfe-4.pdf", "Rapport de PFE")));
                    } catch (RuntimeException e) {
                        log.warn("Demo internship reports skipped: file storage is not reachable ({})", e.getMessage());
                    }
                    List<UUID> reportIds = reports;
                    tx.executeWithoutResult(status -> createInternships(reportIds));
                })));
    }

    private void createInternships(List<UUID> reports) {
        var year = parametrage.currentAcademicYear().orElse(null);
        InternshipNature pfe = natures.findByCode("PFE").orElse(null);
        InternshipNature summer = natures.findByCode("STAGE-ETE")
                .or(() -> natures.findByCode("STAGE-PERFECTIONNEMENT")).orElse(null);
        UUID demoTeacher = teacher("DEMO-T-001");
        UUID amira = teacher("DEMO-T-002");
        UUID karim = teacher("DEMO-T-003");
        if (year == null || pfe == null || summer == null || demoTeacher == null || amira == null || karim == null) {
            return;
        }
        UUID meetingRoom = parametrage.rooms().stream().filter(r -> "B-214".equals(r.code())).findFirst()
                .map(RoomInfo::id).orElse(null);

        Company vermeg = company("Vermeg", "Logiciels financiers", "Tunis");
        Company sofrecom = company("Sofrecom Tunisie", "Télécommunications", "Tunis");
        Company instadeep = company("InstaDeep", "Intelligence artificielle", "Tunis");
        Company biat = company("BIAT", "Banque", "Tunis");

        DefenseSession october = defenses.createSession(new SessionData("Session d'octobre 2026", year.id(),
                LocalDate.of(2026, 10, 26), LocalDate.of(2026, 10, 30), LocalDate.of(2026, 9, 1), null));
        DefenseSession december = defenses.createSession(new SessionData("Session de décembre 2026", year.id(),
                LocalDate.of(2026, 12, 14), LocalDate.of(2026, 12, 18), LocalDate.of(2026, 11, 1),
                LocalDate.of(2026, 12, 5)));
        Jury octoberJury = defenses.createJury(october.getId(), "JURY-OCT-1", LocalDate.of(2026, 10, 28), meetingRoom,
                List.of(new MemberData(karim, null, JuryRole.PRESIDENT), new MemberData(demoTeacher, null,
                        JuryRole.REPORTER), new MemberData(null, "Nadia Hamdi (Vermeg)", JuryRole.MEMBER)));
        Jury decemberJury = defenses.createJury(december.getId(), "JURY-DEC-1", LocalDate.of(2026, 12, 15),
                meetingRoom, List.of(new MemberData(demoTeacher, null, JuryRole.PRESIDENT),
                        new MemberData(amira, null, JuryRole.REPORTER)));

        LocalDate start = LocalDate.of(2026, 9, 7);
        LocalDate end = LocalDate.of(2027, 1, 8); // a PFE lasts 16 weeks at least

        // The demo student: approved, supervised by the demo teacher; the report and the defense request are left
        // to do in the student portal.
        Internship demo = declare("DEMO-0001", pfe, vermeg, "Plateforme de suivi des virements en temps réel",
                start, end, "Ines", "Mabrouk");
        internshipService.approve(demo.getId(), demoTeacher);

        declare("DEMO-0002", pfe, sofrecom, "Supervision réseau par apprentissage automatique", start, end, "Walid",
                "Hadded");

        if (reports != null) {
            Internship requested = declare("DEMO-0003", pfe, instadeep, "Annotation assistée d'images satellites",
                    start, end, "Leila", "Sfaxi");
            internshipService.approve(requested.getId(), demoTeacher);
            internshipService.addDocument(requested, InternshipDocumentType.REPORT, reports.get(0));
            internshipService.authorizeBySupervisor(requested, demoTeacher);
            internshipService.requestDefense(requested, december.getId());

            Internship supervisorOk = declare("DEMO-0004", pfe, biat, "Tableau de bord des risques de crédit",
                    start, end, "Sami", "Ben Amor");
            internshipService.approve(supervisorOk.getId(), demoTeacher);
            internshipService.addDocument(supervisorOk, InternshipDocumentType.REPORT, reports.get(1));
            internshipService.authorizeBySupervisor(supervisorOk, demoTeacher);

            Internship toDefend = declare("DEMO-0005", pfe, vermeg, "Migration d'un monolithe vers des modules",
                    start, end, "Ines", "Mabrouk");
            internshipService.approve(toDefend.getId(), amira);
            internshipService.addDocument(toDefend, InternshipDocumentType.REPORT, reports.get(2));
            internshipService.authorizeBySupervisor(toDefend, amira);
            internshipService.requestDefense(toDefend, december.getId());
            internshipService.authorizeDefense(toDefend.getId());
            defenses.schedule(toDefend.getId(), decemberJury.getId(), LocalTime.of(9, 0), LocalTime.of(10, 0));

            Internship defended = declare("DEMO-0006", pfe, sofrecom, "Portail client pour la fibre optique",
                    LocalDate.of(2026, 5, 4), LocalDate.of(2026, 9, 25), "Walid", "Hadded");
            internshipService.approve(defended.getId(), karim);
            internshipService.addDocument(defended, InternshipDocumentType.REPORT, reports.get(3));
            internshipService.authorizeBySupervisor(defended, karim);
            internshipService.requestDefense(defended, october.getId());
            internshipService.authorizeDefense(defended.getId());
            var defense = defenses.schedule(defended.getId(), octoberJury.getId(), LocalTime.of(10, 0),
                    LocalTime.of(11, 0));
            defenses.recordGrade(defense.getId(), new BigDecimal("16.50"), null);
            internshipService.addDocument(defended, InternshipDocumentType.CERTIFICATE, reports.get(3));
            defenses.publish(defense.getId());
        }

        Internship refused = declare("DEMO-0007", pfe, biat, "Application mobile bancaire", start, end, "Sami",
                "Ben Amor");
        internshipService.refuse(refused.getId(),
                "Le sujet ne correspond pas à la spécialité GLSI : proposez un autre sujet avec l'entreprise.");

        Internship classA = declare("DEMO-0009", pfe, instadeep, "Recommandation de contenus pédagogiques", start,
                end, "Leila", "Sfaxi");
        internshipService.approve(classA.getId(), amira);

        declare("DEMO-0016", summer, sofrecom, "Stage de perfectionnement en administration réseau",
                LocalDate.of(2026, 7, 1), LocalDate.of(2026, 8, 28), "Walid", "Hadded");
    }

    private Internship declare(String matricule, InternshipNature nature, Company company, String title,
            LocalDate start, LocalDate end, String supervisorFirstName, String supervisorLastName) {
        UUID studentId = students.findByMatricule(matricule).orElseThrow().id();
        // Demo internships are recorded as the office would, outside any request session.
        return internshipService.declareIn(studentId, new InternshipData(nature.getId(), company.getId(), null,
                new SupervisorData(supervisorFirstName, supervisorLastName, "Ingénieur encadrant", null, null), title,
                "Analyse du besoin, conception, réalisation et mise en production.", start, end, null), null);
    }

    private Company company(String name, String sector, String city) {
        String email = "stages@" + name.toLowerCase().replaceAll("[^a-z]", "") + ".example";
        return internshipService.createCompany(new CompanyData(name, sector, email, null,
                new Address(null, null, city, null, city, "Tunisie")), true);
    }

    private UUID teacher(String employeeNumber) {
        return teaching.findTeacherByEmployeeNumber(employeeNumber).map(TeacherInfo::id).orElse(null);
    }
}
