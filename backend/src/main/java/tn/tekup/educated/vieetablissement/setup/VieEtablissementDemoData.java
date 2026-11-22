package tn.tekup.educated.vieetablissement.setup;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tn.tekup.educated.scolarite.api.StudentDirectory;
import tn.tekup.educated.scolarite.api.StudentInfo;
import tn.tekup.educated.shared.domain.Audience;
import tn.tekup.educated.shared.domain.PersonType;
import tn.tekup.educated.shared.security.DemoDataUser;
import tn.tekup.educated.shared.security.EstablishmentDirectory;
import tn.tekup.educated.shared.tenant.TenantContext;
import tn.tekup.educated.vieetablissement.domain.AccessDirection;
import tn.tekup.educated.vieetablissement.domain.AccessMethod;
import tn.tekup.educated.vieetablissement.domain.CanteenMenu;
import tn.tekup.educated.vieetablissement.domain.EntryTicketReason;
import tn.tekup.educated.vieetablissement.domain.MealType;
import tn.tekup.educated.vieetablissement.domain.QuestionType;
import tn.tekup.educated.vieetablissement.domain.SurveyPurpose;
import tn.tekup.educated.vieetablissement.domain.SurveyRepository;
import tn.tekup.educated.vieetablissement.service.CampusService;
import tn.tekup.educated.vieetablissement.service.SurveyService;
import tn.tekup.educated.vieetablissement.service.SurveyService.QuestionData;
import tn.tekup.educated.vieetablissement.service.SurveyService.SurveyData;

/**
 * Canteen menus for the next two weeks (one reserved by the demo student), three open surveys, infirmary visits,
 * entry tickets and access control events.
 */
@Component
@Order(92)
@ConditionalOnBooleanProperty("educated.bootstrap.demo-extras")
class VieEtablissementDemoData implements ApplicationRunner {

    private static final List<String> LUNCHES = List.of(
            "Couscous au poulet, salade méchouia, fruit",
            "Lasagnes, salade verte, yaourt",
            "Poisson grillé, riz aux légumes, orange",
            "Ojja merguez, pain, crème dessert",
            "Escalope panée, frites, salade de fruits");

    private final EstablishmentDirectory establishments;
    private final SurveyRepository surveyRepository;
    private final SurveyService surveys;
    private final CampusService campus;
    private final StudentDirectory students;
    private final TransactionTemplate tx;

    VieEtablissementDemoData(EstablishmentDirectory establishments, SurveyRepository surveyRepository,
            SurveyService surveys, CampusService campus, StudentDirectory students,
            PlatformTransactionManager transactionManager) {
        this.establishments = establishments;
        this.surveyRepository = surveyRepository;
        this.surveys = surveys;
        this.campus = campus;
        this.students = students;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        establishments.allEstablishmentIds().stream().findFirst().ifPresent(establishmentId ->
                TenantContext.runAs(establishmentId, () -> DemoDataUser.runAs(DemoDataUser.ID, () ->
                        tx.executeWithoutResult(status -> createExtras()))));
    }

    private void createExtras() {
        if (!surveyRepository.findAllByOrderByCreatedAtDesc().isEmpty()) {
            return;
        }
        StudentInfo demo = students.findByMatricule("DEMO-0001").orElse(null);
        StudentInfo other = students.findByMatricule("DEMO-0004").orElse(null);
        if (demo == null || other == null) {
            return;
        }

        LocalDate monday = LocalDate.now().plusWeeks(1).with(DayOfWeek.MONDAY);
        CanteenMenu firstMenu = null;
        for (int week = 0; week < 2; week++) {
            for (int day = 0; day < 5; day++) {
                CanteenMenu menu = campus.createMenu(monday.plusWeeks(week).plusDays(day), MealType.LUNCH,
                        LUNCHES.get((day + week) % LUNCHES.size()), new BigDecimal("2.500"));
                if (firstMenu == null) {
                    firstMenu = menu;
                }
            }
        }
        campus.reserve(firstMenu.getId(), PersonType.STUDENT, demo.id());

        Instant now = Instant.now();
        Instant inThreeWeeks = now.plus(21, ChronoUnit.DAYS);
        surveys.create(new SurveyData("Satisfaction du restaurant universitaire",
                "Aidez-nous à améliorer les repas servis au campus.", SurveyPurpose.GENERAL, Audience.STUDENTS, null,
                now.minus(2, ChronoUnit.DAYS), inThreeWeeks, true, List.of(
                        new QuestionData("Note globale des repas", QuestionType.RATING, null, true),
                        new QuestionData("À quelle fréquence mangez-vous au campus ?", QuestionType.SINGLE_CHOICE,
                                List.of("Tous les jours", "2 à 3 fois par semaine", "Rarement"), true),
                        new QuestionData("Vos suggestions", QuestionType.TEXT, null, false))));
        surveys.create(new SurveyData("Évaluation des enseignements du semestre 1",
                "Questionnaire anonyme sur l'organisation des cours.", SurveyPurpose.COURSE_EVALUATION,
                Audience.STUDENTS, null, now.minus(1, ChronoUnit.DAYS), inThreeWeeks, true, List.of(
                        new QuestionData("Clarté des cours", QuestionType.RATING, null, true),
                        new QuestionData("Ce qui vous aide le plus", QuestionType.MULTIPLE_CHOICE,
                                List.of("Supports en ligne", "Travaux pratiques", "Exercices corrigés"), false))));
        surveys.create(new SurveyData("Équipement des salles",
                "Signalez ce qui manque dans les salles où vous enseignez.", SurveyPurpose.GENERAL, Audience.TEACHERS,
                null, now.minus(3, ChronoUnit.DAYS), inThreeWeeks, false, List.of(
                        new QuestionData("Salle concernée", QuestionType.TEXT, null, true),
                        new QuestionData("État du vidéoprojecteur", QuestionType.SINGLE_CHOICE,
                                List.of("Fonctionne", "En panne", "Absent"), true))));

        ZoneId zone = ZoneId.systemDefault();
        campus.recordVisit(other.id(), LocalDate.now().minusDays(9).atTime(11, 20).atZone(zone).toInstant(),
                "Maux de tête", "Repos 30 minutes, paracétamol", false, null);
        campus.recordVisit(demo.id(), LocalDate.now().minusDays(3).atTime(15, 5).atZone(zone).toInstant(),
                "Petite blessure au doigt en TP", "Désinfection et pansement", false, "Aucun");
        campus.issueTicket(demo.id(), EntryTicketReason.LATE_ARRIVAL, LocalDate.now().minusDays(4),
                "Retard de 20 minutes (transport)", null);
        campus.issueTicket(other.id(), EntryTicketReason.AFTER_ABSENCE, LocalDate.now().minusDays(1),
                "Retour après deux jours d'absence", null);

        var gate = campus.createAccessPoint("PORTAIL", "Portail principal", null);
        campus.createAccessPoint("BIBLIO", "Bibliothèque", null);
        UUID[] people = {demo.id(), other.id()};
        for (UUID person : people) {
            campus.recordAccess(gate.getId(), PersonType.STUDENT, person, AccessDirection.IN, AccessMethod.CARD, true);
        }
        campus.recordAccess(gate.getId(), PersonType.STUDENT, other.id(), AccessDirection.OUT, AccessMethod.CARD, true);
    }
}
