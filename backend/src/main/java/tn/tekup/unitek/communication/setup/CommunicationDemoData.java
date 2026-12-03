package tn.tekup.unitek.communication.setup;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tn.tekup.unitek.administration.api.AccountDirectory;
import tn.tekup.unitek.communication.domain.Conversation;
import tn.tekup.unitek.communication.domain.MessageCategory;
import tn.tekup.unitek.communication.domain.News;
import tn.tekup.unitek.communication.domain.NewsRepository;
import tn.tekup.unitek.communication.domain.NewsStatus;
import tn.tekup.unitek.communication.service.ChatService;
import tn.tekup.unitek.communication.service.MessageService;
import tn.tekup.unitek.communication.service.MessageService.MessageData;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.pedagogie.api.TeacherInfo;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;
import tn.tekup.unitek.scolarite.api.StudentDirectory;
import tn.tekup.unitek.shared.domain.Audience;
import tn.tekup.unitek.shared.domain.PersonType;
import tn.tekup.unitek.shared.security.DemoDataUser;
import tn.tekup.unitek.shared.security.EstablishmentDirectory;
import tn.tekup.unitek.shared.tenant.TenantContext;

/**
 * Actualités (online, programmée, expirée and a draft), messages from the scolarité to the students, to the demo class and to the
 * teachers, and a conversation between the demo student and the demo teacher. Sent as the scolarité demo account,
 * so it runs after the demo accounts are prepared.
 */
@Component
@Order(91)
@ConditionalOnBooleanProperty("unitek.bootstrap.demo-extras")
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
        LocalDate today = LocalDate.now();
        news("Journée portes ouvertes le 5 décembre",
                "Le campus ouvre ses portes aux futurs étudiants le samedi 5 décembre de 9 h à 16 h. Les étudiants "
                        + "volontaires pour présenter leur spécialité peuvent s'inscrire à la scolarité.",
                List.of("staff:all", "ens:all", "etu:all"), today.minusDays(3), today.plusDays(10), true);
        news("Calendrier des examens du semestre 1 publié",
                "Le calendrier de la session principale (11 au 22 janvier) est disponible dans la rubrique Examens. "
                        + "Vérifiez votre salle la veille de chaque épreuve.",
                List.of("etu:all"), today.minusDays(1), today.plusDays(30), true);
        news("Saisie des notes de contrôle continu",
                "Les grilles de contrôle continu du semestre 1 doivent être confirmées avant le 18 décembre.",
                List.of("ens:all"), today.plusDays(4), today.plusDays(16), true);
        news("Inscriptions au tournoi de football inter-classes",
                "Le tournoi a eu lieu du 10 au 20 novembre. Merci à toutes les équipes.",
                List.of("etu:all"), today.minusDays(40), today.minusDays(12), true);
        News draft = news("Élection des délégués de classe",
                "Brouillon : dates et modalités à confirmer avec la direction des études.", List.of("etu:all"),
                today.plusDays(7), today.plusDays(21), false);
        draft.setStatus(NewsStatus.DRAFT);
        draft.setPublishedAt(null);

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

    /** A published actualité shown between the two dates (notified when it is online on the day it is made). */
    private News news(String title, String body, List<String> targets, LocalDate from, LocalDate to, boolean notify) {
        News item = new News();
        item.setTitle(title);
        item.setBody(body);
        item.setTargets(targets);
        item.setAudience(Audience.ALL);
        item.setStartDate(from);
        item.setEndDate(to);
        item.setNotify(notify);
        item.setStatus(NewsStatus.PUBLISHED);
        item.setPublishedAt(Instant.now());
        if (!from.isAfter(LocalDate.now())) {
            item.setNotifiedAt(Instant.now());
        }
        return news.save(item);
    }

    private void say(Conversation conversation, UUID author, String content) {
        DemoDataUser.runAs(author, () -> chat.send(conversation.getId(), author, content));
    }
}
