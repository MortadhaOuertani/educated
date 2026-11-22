package tn.tekup.educated.scolarite.setup;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tn.tekup.educated.parametrage.api.ParametrageDirectory;
import tn.tekup.educated.parametrage.api.SchoolClassInfo;
import tn.tekup.educated.scolarite.domain.DocumentRequest;
import tn.tekup.educated.scolarite.domain.DocumentRequestStatus;
import tn.tekup.educated.scolarite.domain.DocumentType;
import tn.tekup.educated.scolarite.domain.DocumentTypeRepository;
import tn.tekup.educated.scolarite.domain.EnrollmentType;
import tn.tekup.educated.scolarite.domain.SanctionType;
import tn.tekup.educated.scolarite.domain.Student;
import tn.tekup.educated.scolarite.domain.StudentRepository;
import tn.tekup.educated.scolarite.service.DocumentRequestService;
import tn.tekup.educated.scolarite.service.EnrollmentService;
import tn.tekup.educated.scolarite.service.SanctionService;
import tn.tekup.educated.scolarite.service.StudentService;
import tn.tekup.educated.scolarite.service.StudentService.GuardianData;
import tn.tekup.educated.scolarite.service.StudentService.StudentData;
import tn.tekup.educated.shared.domain.Address;
import tn.tekup.educated.shared.domain.Gender;
import tn.tekup.educated.shared.domain.PersonInfo;
import tn.tekup.educated.shared.security.DemoDataUser;
import tn.tekup.educated.shared.security.EstablishmentDirectory;
import tn.tekup.educated.shared.tenant.TenantContext;

/**
 * Twenty more demo students spread over the three demo classes, a few guardians, a sanction and document requests
 * at every step (four of them for the demo student). Runs once, after {@link ScolariteBootstrap}.
 */
@Component
@Order(31)
@ConditionalOnBooleanProperty("educated.bootstrap.demo-extras")
class ScolariteDemoData implements ApplicationRunner {

    private record NewStudent(String firstName, String lastName, Gender gender, String classCode) {
    }

    private static final String CLASS_B = "ING-5-S-GLSI-B";
    private static final String CLASS_A = "ING-5-S-GLSI-A";
    private static final String CLASS_4 = "ING-4-S-INFO-A";

    private static final List<NewStudent> STUDENTS = List.of(
            new NewStudent("Yasmine", "Ben Ali", Gender.FEMALE, CLASS_B),
            new NewStudent("Mohamed", "Trabelsi", Gender.MALE, CLASS_B),
            new NewStudent("Ines", "Gharbi", Gender.FEMALE, CLASS_B),
            new NewStudent("Aziz", "Mansouri", Gender.MALE, CLASS_B),
            new NewStudent("Salma", "Jebali", Gender.FEMALE, CLASS_B),
            new NewStudent("Oussama", "Hammami", Gender.MALE, CLASS_B),
            new NewStudent("Rania", "Bouazizi", Gender.FEMALE, CLASS_B),
            new NewStudent("Firas", "Khelifi", Gender.MALE, CLASS_A),
            new NewStudent("Nour", "Chaabane", Gender.FEMALE, CLASS_A),
            new NewStudent("Hamza", "Sassi", Gender.MALE, CLASS_A),
            new NewStudent("Eya", "Mejri", Gender.FEMALE, CLASS_A),
            new NewStudent("Skander", "Dridi", Gender.MALE, CLASS_A),
            new NewStudent("Mariem", "Ayari", Gender.FEMALE, CLASS_A),
            new NewStudent("Youssef", "Ferchichi", Gender.MALE, CLASS_A),
            new NewStudent("Amal", "Zouari", Gender.FEMALE, CLASS_4),
            new NewStudent("Bilel", "Rekik", Gender.MALE, CLASS_4),
            new NewStudent("Chaima", "Baccouche", Gender.FEMALE, CLASS_4),
            new NewStudent("Wassim", "Karray", Gender.MALE, CLASS_4),
            new NewStudent("Sarra", "Lahmar", Gender.FEMALE, CLASS_4),
            new NewStudent("Ahmed", "Ouertani", Gender.MALE, CLASS_4));

    private final EstablishmentDirectory establishments;
    private final StudentRepository students;
    private final StudentService studentService;
    private final EnrollmentService enrollmentService;
    private final SanctionService sanctions;
    private final DocumentRequestService documentRequests;
    private final DocumentTypeRepository documentTypes;
    private final ParametrageDirectory parametrage;
    private final TransactionTemplate tx;

    ScolariteDemoData(EstablishmentDirectory establishments, StudentRepository students, StudentService studentService,
            EnrollmentService enrollmentService, SanctionService sanctions, DocumentRequestService documentRequests,
            DocumentTypeRepository documentTypes, ParametrageDirectory parametrage,
            PlatformTransactionManager transactionManager) {
        this.establishments = establishments;
        this.students = students;
        this.studentService = studentService;
        this.enrollmentService = enrollmentService;
        this.sanctions = sanctions;
        this.documentRequests = documentRequests;
        this.documentTypes = documentTypes;
        this.parametrage = parametrage;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        establishments.allEstablishmentIds().stream().findFirst().ifPresent(establishmentId ->
                TenantContext.runAs(establishmentId, () -> DemoDataUser.runAs(DemoDataUser.ID, () ->
                        tx.executeWithoutResult(status -> createExtras()))));
    }

    private void createExtras() {
        if (students.findByMatricule("DEMO-0002").isPresent()) {
            return;
        }
        var year = parametrage.currentAcademicYear().orElse(null);
        if (year == null) {
            return;
        }
        Map<String, UUID> classIds = new HashMap<>();
        for (SchoolClassInfo schoolClass : parametrage.schoolClassesOf(year.id())) {
            classIds.put(schoolClass.code(), schoolClass.id());
        }
        if (!classIds.containsKey(CLASS_A) || !classIds.containsKey(CLASS_4)) {
            return;
        }

        List<Student> created = new ArrayList<>();
        for (int i = 0; i < STUDENTS.size(); i++) {
            NewStudent s = STUDENTS.get(i);
            String matricule = "DEMO-%04d".formatted(i + 2);
            String email = (s.firstName() + "." + s.lastName()).toLowerCase().replace(' ', '-') + "@educated.local";
            var person = new PersonInfo(s.firstName(), s.lastName(), null, null, s.gender(),
                    LocalDate.of(2002 + i % 3, 1 + i % 12, 3 + i), "Tunis", "Tunisienne", null, null, email, null,
                    "+216 2%07d".formatted(1000000 + i * 37919), null, null);
            Student student = studentService.create(new StudentData(person, matricule, LocalDate.of(2022, 9, 15),
                    i % 2 == 0 ? "Mathématiques" : "Sciences de l'informatique", new BigDecimal("13.50"), 2022, null));
            enrollmentService.enroll(student.getId(), classIds.get(s.classCode()), EnrollmentType.RE_ENROLLMENT,
                    LocalDate.of(2026, 9, 1), false);
            created.add(student);
        }

        // A parent for the demo student and for two others.
        Student demo = students.findByMatricule(ScolariteBootstrap.DEMO_MATRICULE).orElseThrow();
        addParent(demo, "Lotfi", "Student", Gender.MALE, "PERE");
        addParent(created.get(0), "Samia", "Ben Ali", Gender.FEMALE, "MERE");
        addParent(created.get(7), "Hichem", "Khelifi", Gender.MALE, "PERE");

        sanctions.issue(created.get(5).getId(), SanctionType.WARNING, "Retards répétés en début de séance",
                LocalDate.of(2026, 10, 20), null, null, false);

        List<DocumentType> types = documentTypes.findAllByActiveTrueOrderByCodeAscLanguageAsc();
        DocumentType enrollmentFr = type(types, "ATTESTATION_INSCRIPTION", "FR");
        DocumentType presenceFr = type(types, "ATTESTATION_PRESENCE", "FR");
        DocumentType transcript = type(types, "RELEVE_NOTES", "FR");
        DocumentType payment = type(types, "ATTESTATION_PAIEMENT", "FR");

        // The demo student: one request at each step.
        request(demo, enrollmentFr, "Dossier de bourse", DocumentRequestStatus.DONE, null);
        request(demo, transcript, "Candidature pour un master", DocumentRequestStatus.IN_PROGRESS, null);
        request(demo, payment, "Remboursement par l'employeur", DocumentRequestStatus.SUBMITTED, null);
        request(demo, presenceFr, "Demande pour l'employeur", DocumentRequestStatus.REJECTED,
                "Attestation déjà délivrée le mois dernier : passez la retirer à la scolarité.");
        // A few for other students, so the back-office list has work to do.
        request(created.get(1), enrollmentFr, "Visa d'études", DocumentRequestStatus.SUBMITTED, null);
        request(created.get(3), presenceFr, null, DocumentRequestStatus.SUBMITTED, null);
        request(created.get(8), transcript, "Inscription en double diplôme", DocumentRequestStatus.IN_PROGRESS, null);
        request(created.get(14), enrollmentFr, "Abonnement de transport", DocumentRequestStatus.DONE, null);
    }

    private void addParent(Student student, String firstName, String lastName, Gender gender, String kinship) {
        var person = new PersonInfo(firstName, lastName, null, null, gender, null, null, "Tunisienne", null, null, null,
                null, "+216 98 000 000", new Address(null, null, "Tunis", null, "Tunis", "Tunisie"), null);
        studentService.addGuardian(student.getId(), new GuardianData(person, null, null, null, "fr", true), kinship,
                true, true);
    }

    private static DocumentType type(List<DocumentType> types, String code, String language) {
        return types.stream().filter(t -> t.getCode().equals(code) && t.getLanguage().name().equals(language))
                .findFirst().orElseThrow();
    }

    /** Creates the request, then moves it step by step to the wanted status. */
    private void request(Student student, DocumentType type, String reason, DocumentRequestStatus target,
            String rejectionReason) {
        DocumentRequest request = documentRequests.create(student.getId(), type.getId(), reason, null);
        if (target == DocumentRequestStatus.SUBMITTED) {
            return;
        }
        if (target == DocumentRequestStatus.REJECTED) {
            documentRequests.changeStatus(request.getId(), DocumentRequestStatus.REJECTED, rejectionReason);
            return;
        }
        documentRequests.changeStatus(request.getId(), DocumentRequestStatus.IN_PROGRESS, null);
        if (target == DocumentRequestStatus.DONE) {
            documentRequests.changeStatus(request.getId(), DocumentRequestStatus.DONE, null);
        }
    }
}
