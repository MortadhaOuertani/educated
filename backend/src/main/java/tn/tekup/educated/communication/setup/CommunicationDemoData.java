package tn.tekup.educated.communication.setup;

import java.util.List;
import java.util.UUID;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tn.tekup.educated.administration.api.AccountDirectory;
import tn.tekup.educated.communication.domain.Conversation;
import tn.tekup.educated.communication.domain.MessageCategory;
import tn.tekup.educated.communication.domain.NewsRepository;
import tn.tekup.educated.communication.service.ChatService;
import tn.tekup.educated.communication.service.MessageService;
import tn.tekup.educated.communication.service.MessageService.MessageData;
import tn.tekup.educated.parametrage.api.ParametrageDirectory;
import tn.tekup.educated.pedagogie.api.TeacherInfo;
import tn.tekup.educated.pedagogie.api.TeachingDirectory;
import tn.tekup.educated.scolarite.api.StudentDirectory;
import tn.tekup.educated.shared.domain.Audience;
import tn.tekup.educated.shared.domain.PersonType;
import tn.tekup.educated.shared.security.DemoDataUser;
import tn.tekup.educated.shared.security.EstablishmentDirectory;
import tn.tekup.educated.shared.tenant.TenantContext;

/**
 * News (three published, one draft), messages from the scolarité to the students, to the demo class and to the
 * teachers, and a conversation between the demo student and the demo teacher. Sent as the scolarité demo account,
 * so it runs after the demo accounts are prepared.
 */
@Component
@Order(91)
@ConditionalOnBooleanProperty("educated.bootstrap.demo-extras")
class CommunicationDemoData implements ApplicationRunner {

    private final EstablishmentDirectory establishments;
    private final NewsRepository news;
    private final MessageService messages;
    private final ChatService chat;
    private final AccountDirectory accounts;
    private final ParametrageDirectory parametrage;
    private final StudentDirectory students;
    private final TeachingDirectory teaching;
    private final TransactionTemplate tx;

    CommunicationDemoData(EstablishmentDirectory establishments, NewsRepository news, MessageService messages,
            ChatService chat, AccountDirectory accounts, ParametrageDirectory parametrage, StudentDirectory students,
            TeachingDirectory teaching, PlatformTransactionManager transactionManager) {
        this.establishments = establishments;
        this.news = news;
        this.messages = messages;
        this.chat = chat;
        this.accounts = accounts;
        this.parametrage = parametrage;
        this.students = students;
        this.teaching = teaching;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        establishments.allEstablishmentIds().stream().findFirst().ifPresent(establishmentId ->
                TenantContext.runAs(establishmentId, () -> {
                    UUID staff = tx.execute(status -> accounts.usersOfEstablishment(PersonType.STAFF).stream()
                            .findFirst().orElse(null));
                    if (staff != null) {
                        DemoDataUser.runAs(staff, () -> tx.executeWithoutResult(status -> createExtras(staff)));
                    }
                }));
    }

    private void createExtras(UUID staff) {
        if (!news.findAllByOrderByCreatedAtDesc().isEmpty()) {
            return;
        }
        var publishedOne = messages.createNews("Journée portes ouvertes le 5 décembre",
                "Le campus ouvre ses portes aux futurs étudiants le samedi 5 décembre de 9 h à 16 h. Les étudiants "
                        + "volontaires pour présenter leur spécialité peuvent s'inscrire à la scolarité.",
                Audience.ALL);
        messages.publishNews(publishedOne.getId());
        var publishedTwo = messages.createNews("Calendrier des examens du semestre 1 publié",
                "Le calendrier de la session principale (11 au 22 janvier) est disponible dans la rubrique Examens. "
                        + "Vérifiez votre salle la veille de chaque épreuve.",
                Audience.STUDENTS);
        messages.publishNews(publishedTwo.getId());
        var publishedThree = messages.createNews("Saisie des notes de contrôle continu",
                "Les grilles de contrôle continu du semestre 1 doivent être confirmées avant le 18 décembre.",
                Audience.TEACHERS);
        messages.publishNews(publishedThree.getId());
        messages.createNews("Élection des délégués de classe",
                "Brouillon : dates et modalités à confirmer avec la direction des études.", Audience.STUDENTS);

        messages.send(new MessageData("Dépôt des dossiers de bourse",
                "Les dossiers de bourse sont à déposer à la scolarité avant le 15 décembre, avec l'attestation "
                        + "d'inscription et l'avis d'imposition des parents.",
                Audience.STUDENTS, MessageCategory.SCOLARITE, null, true, false, false));
        var year = parametrage.currentAcademicYear().orElse(null);
        if (year != null) {
            parametrage.schoolClassesOf(year.id()).stream().filter(c -> "ING-5-S-GLSI-B".equals(c.code()))
                    .findFirst().ifPresent(classB -> messages.send(new MessageData("Changement de salle jeudi",
                            "La séance de jeudi aura lieu exceptionnellement en salle B-214.", Audience.STUDENTS,
                            MessageCategory.PEDAGOGY, classB.id(), true, false, false)));
        }
        messages.send(new MessageData("Réunion pédagogique du 2 décembre",
                "La réunion de fin de période aura lieu le 2 décembre à 17 h 30 en salle B-214.", Audience.TEACHERS,
                MessageCategory.ADMINISTRATION, null, true, false, false));

        UUID studentUser = students.findByMatricule("DEMO-0001")
                .flatMap(s -> accounts.userIdsOf(PersonType.STUDENT, List.of(s.id())).stream().findFirst())
                .orElse(null);
        UUID teacherUser = teaching.findTeacherByEmployeeNumber("DEMO-T-001").map(TeacherInfo::id)
                .flatMap(id -> accounts.userIdsOf(PersonType.TEACHER, List.of(id)).stream().findFirst())
                .orElse(null);
        if (studentUser != null && teacherUser != null) {
            Conversation conversation = chat.directConversation(studentUser, teacherUser);
            // Each message is written as its author: the sender shown in the portals is the record's creator.
            say(conversation, studentUser, "Bonjour Madame, le TP 4 doit-il être rendu en binôme ou individuellement ?");
            say(conversation, teacherUser, "Bonjour, en binôme. Indiquez les deux noms dans le fichier README.");
            say(conversation, studentUser, "Merci, c'est noté.");
        }
        if (teacherUser != null) {
            Conversation withStaff = chat.directConversation(teacherUser, staff);
            say(withStaff, staff, "Bonjour, pouvez-vous confirmer votre disponibilité pour le jury du 15 décembre ?");
        }
    }

    private void say(Conversation conversation, UUID author, String content) {
        DemoDataUser.runAs(author, () -> chat.send(conversation.getId(), author, content));
    }
}
