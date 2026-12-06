package tn.tekup.unitek;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import tn.tekup.unitek.support.IntegrationTest;

class CommunicationIntegrationTest extends IntegrationTest {

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void eventsOfOtherModulesBecomeNotifications() throws Exception {
        String types = body(mvc.perform(get("/api/scolarite/document-types").with(as("student.demo"))));
        List<String> ids = read(types, "$[?(@.code == 'ATTESTATION_PRESENCE')].id");
        String request = read(body(mvc.perform(multipart("/api/student/document-requests").with(as("student.demo"))
                .param("documentTypeId", ids.getFirst()))), "$.id");
        mvc.perform(patch("/api/scolarite/document-requests/" + request + "/status").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"IN_PROGRESS\"}"))
                .andExpect(status().isOk());

        mvc.perform(get("/api/me/notifications").with(as("student.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].type").value("DOCUMENT"))
                .andExpect(jsonPath("$[0].body").value("Votre demande est maintenant : en traitement."));
        mvc.perform(post("/api/me/notifications/read-all").with(as("student.demo"))).andExpect(status().isNoContent());
        mvc.perform(get("/api/me/notifications/unread-count").with(as("student.demo")))
                .andExpect(jsonPath("$.count").value(0));
    }

    @Test
    void messagesReachTheChosenClassAndRespectPreferences() throws Exception {
        mvc.perform(put("/api/me/notification-preferences").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\": \"MESSAGE\", \"inApp\": false, \"push\": false, \"email\": true, \"sms\": false}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/communication/messages").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"subject": "Réunion de classe", "body": "Jeudi à 14h", "audience": "STUDENTS",
                                 "category": "SCOLARITE", "schoolClassId": "%s"}
                                """.formatted(demoClassId())))
                .andExpect(status().isCreated());

        String inbox = body(mvc.perform(get("/api/me/messages").with(as("student.demo")))
                .andExpect(jsonPath("$[*].subject", hasItem("Réunion de classe"))));
        mvc.perform(post("/api/me/messages/" + read(inbox, "$[0].id") + "/read").with(as("student.demo")))
                .andExpect(jsonPath("$.readAt").isNotEmpty());
        mvc.perform(get("/api/me/notifications").with(as("student.demo")))
                .andExpect(jsonPath("$[*].title", not(hasItem("Réunion de classe"))));
        mvc.perform(get("/api/me/messages").with(as("teacher.demo")))
                .andExpect(jsonPath("$[*].subject", not(hasItem("Réunion de classe"))));
        mvc.perform(post("/api/communication/messages").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"subject\": \"x\", \"audience\": \"ALL\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void newsReachTheirRecipientsOnlyBetweenTheirDates() throws Exception {
        LocalDate today = LocalDate.now();
        mvc.perform(post("/api/me/actualites").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content(news("Conseil pédagogique", "[\"ens:all\"]", today, today.plusDays(5), true)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.state").value("LIVE"))
                .andExpect(jsonPath("$.targets[0].label").value("Tous les enseignants"));
        mvc.perform(post("/api/me/actualites").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content(news("Fermeture du campus", "[\"ens:all\"]", today.plusDays(2), today.plusDays(5), true)))
                .andExpect(jsonPath("$.state").value("SCHEDULED"));

        mvc.perform(get("/api/me/news").with(as("teacher.demo")))
                .andExpect(jsonPath("$[*].title", hasItem("Conseil pédagogique")))
                .andExpect(jsonPath("$[*].title", not(hasItem("Fermeture du campus"))));
        mvc.perform(get("/api/me/news").with(as("student.demo")))
                .andExpect(jsonPath("$[*].title", not(hasItem("Conseil pédagogique"))));
        mvc.perform(get("/api/me/notifications").with(as("teacher.demo")))
                .andExpect(jsonPath("$[*].title", hasItem("Conseil pédagogique")))
                .andExpect(jsonPath("$[*].title", not(hasItem("Fermeture du campus"))));
        mvc.perform(get("/api/communication/news").with(as("superadmin")).param("state", "SCHEDULED"))
                .andExpect(jsonPath("$[*].title", hasItem("Fermeture du campus")));
    }

    @Test
    void aProgrammeeNewsIsNotifiedToEveryRecipientWhenItsDayComes() throws Exception {
        LocalDate today = LocalDate.now();
        String id = read(body(mvc.perform(post("/api/me/actualites").with(as("superadmin"))
                .contentType(MediaType.APPLICATION_JSON)
                .content(news("Portes ouvertes du lycée", "[\"etu:all\"]", today.plusDays(1), today.plusDays(4), true)))
                .andExpect(jsonPath("$.state").value("SCHEDULED"))), "$.id");
        // The next day: the first to open the actualités is a recipient, and gets the notification too.
        jdbc.update("update communication.news set start_date = ? where id = ?", today, UUID.fromString(id));
        mvc.perform(get("/api/me/news").with(as("student.demo")))
                .andExpect(jsonPath("$[*].title", hasItem("Portes ouvertes du lycée")));
        mvc.perform(get("/api/me/notifications").with(as("student.demo")))
                .andExpect(jsonPath("$[?(@.title == 'Portes ouvertes du lycée')].link", hasItem("/actualites")));
        mvc.perform(get("/api/communication/news").with(as("superadmin")).param("state", "LIVE"))
                .andExpect(jsonPath("$[?(@.id == '" + id + "')].notifiedAt").isNotEmpty());
    }

    @Test
    void teachersPublishOnlyForTheirClassesAndStudentsNotAtAll() throws Exception {
        LocalDate today = LocalDate.now();
        String picker = body(mvc.perform(get("/api/me/recipients").with(as("teacher.demo")).param("mode", "news"))
                .andExpect(jsonPath("$.tabs.length()").value(1))
                .andExpect(jsonPath("$.tabs[0].label").value("Mes classes")));
        List<String> classes = read(picker, "$.tabs[0].sections[0].items[*].key");
        mvc.perform(post("/api/me/actualites").with(as("teacher.demo")).contentType(MediaType.APPLICATION_JSON)
                        .content(news("Sortie pédagogique", "[\"etu:all\"]", today, today.plusDays(3), false)))
                .andExpect(status().is4xxClientError());
        mvc.perform(post("/api/me/actualites").with(as("teacher.demo")).contentType(MediaType.APPLICATION_JSON)
                        .content(news("Sortie pédagogique", "[\"" + classes.getFirst() + "\"]", today, today.plusDays(3), false)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.authorRole").value("ens"));
        mvc.perform(post("/api/me/actualites").with(as("student.demo")).contentType(MediaType.APPLICATION_JSON)
                        .content(news("Fête de fin d'année", "[\"etu:all\"]", today, today.plusDays(3), false)))
                .andExpect(status().is4xxClientError());
    }

    @Test
    void anExpiredNewsStaysInTheHistoryAndCanBeRepublished() throws Exception {
        LocalDate today = LocalDate.now();
        String id = read(body(mvc.perform(post("/api/me/actualites").with(as("superadmin"))
                .contentType(MediaType.APPLICATION_JSON)
                .content(news("Semaine de l'innovation", "[\"etu:all\"]", today, today.plusDays(2), false)))), "$.id");
        // Ten days later: it ended yesterday.
        jdbc.update("update communication.news set start_date = ?, end_date = ? where id = ?", today.minusDays(10),
                today.minusDays(1), UUID.fromString(id));

        mvc.perform(get("/api/me/news").with(as("student.demo")))
                .andExpect(jsonPath("$[*].title", not(hasItem("Semaine de l'innovation"))));
        mvc.perform(get("/api/me/actualites/historique").with(as("superadmin")))
                .andExpect(jsonPath("$[*].id", hasItem(id)));
        mvc.perform(post("/api/me/actualites/" + id + "/republish").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"startDate": "%s", "endDate": "%s", "notifyRecipients": false}
                                """.formatted(today, today.plusDays(7))))
                .andExpect(jsonPath("$.state").value("LIVE"));
        mvc.perform(get("/api/me/news").with(as("student.demo")))
                .andExpect(jsonPath("$[*].title", hasItem("Semaine de l'innovation")));
        mvc.perform(get("/api/me/actualites/historique").with(as("superadmin")))
                .andExpect(jsonPath("$[?(@.id == '" + id + "')].republishedFrom", hasItem(today.toString())));
    }

    @Test
    void theAdministrationWritesByNiveauSpecialiteAndClass() throws Exception {
        mvc.perform(get("/api/me/recipients").with(as("scolarite.agent")))
                .andExpect(jsonPath("$.tabs[*].sections[*].title", hasItem("Par spécialité")))
                .andExpect(jsonPath("$.tabs[*].sections[*].items[*].key", hasItem("etu:yr:ING-5")))
                .andExpect(jsonPath("$.tabs[*].sections[*].items[*].key", hasItem("ens:yr:ING-5")))
                .andExpect(jsonPath("$.tabs[*].sections[*].items[*].key", hasItem("ens:cls:" + demoClassId())))
                .andExpect(jsonPath("$.tabs[*].sections[*].items[*].key", hasItem("ens:lvl:" + demoStudyLevelId())));

        mvc.perform(post("/api/me/mail").with(as("scolarite.agent")).contentType(MediaType.APPLICATION_JSON)
                        .content(mail("Forum des entreprises ING-5", "[\"etu:yr:ING-5\", \"ens:yr:ING-5\"]")))
                .andExpect(status().isCreated());
        mvc.perform(get("/api/me/mail").with(as("student.demo")).param("box", "in"))
                .andExpect(jsonPath("$[*].subject", hasItem("Forum des entreprises ING-5")));
        mvc.perform(get("/api/me/mail").with(as("teacher.demo")).param("box", "in"))
                .andExpect(jsonPath("$[*].subject", hasItem("Forum des entreprises ING-5")));
    }

    @Test
    void aStudentWritesToTheAdministrationWhoReplies() throws Exception {
        mvc.perform(get("/api/me/recipients").with(as("student.demo")))
                .andExpect(jsonPath("$.tabs[*].label", hasItem("Mes enseignants")))
                .andExpect(jsonPath("$.tabs[*].label", not(hasItem("Étudiants"))));
        mvc.perform(post("/api/me/mail").with(as("student.demo")).contentType(MediaType.APPLICATION_JSON)
                        .content(mail("Entre étudiants", "[\"etu:all\"]")))
                .andExpect(status().is4xxClientError());
        String sent = read(body(mvc.perform(post("/api/me/mail").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content(mail("Attestation d'inscription", "[\"staff:all\"]")))
                .andExpect(status().isCreated())), "$.id");

        mvc.perform(get("/api/me/mail").with(as("scolarite.agent")))
                .andExpect(jsonPath("$[?(@.id == '" + sent + "')].unread", hasItem(true)))
                .andExpect(jsonPath("$[?(@.id == '" + sent + "')].whoRole", hasItem("etu")));
        mvc.perform(get("/api/me/mail/" + sent).with(as("scolarite.agent")))
                .andExpect(jsonPath("$.canReply").value(true))
                .andExpect(jsonPath("$.to[0].label").value("Tout le personnel"));
        mvc.perform(get("/api/me/mail").with(as("scolarite.agent")))
                .andExpect(jsonPath("$[?(@.id == '" + sent + "')].unread", hasItem(false)));
        mvc.perform(post("/api/me/mail").with(as("scolarite.agent")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"subject\": \"Re : Attestation\", \"body\": \"Elle est prête.\", \"replyToId\": \"" + sent + "\"}"))
                .andExpect(status().isCreated());

        mvc.perform(get("/api/me/mail/" + sent).with(as("student.demo")))
                .andExpect(jsonPath("$.replies[0].body").value("Elle est prête."));
        mvc.perform(get("/api/me/mail").with(as("student.demo")).param("box", "in"))
                .andExpect(jsonPath("$[*].subject", hasItem("Re : Attestation")));
        mvc.perform(get("/api/me/mail/" + sent).with(as("teacher.demo"))).andExpect(status().isNotFound());
    }

    @Test
    void draftsStayWithTheirAuthor() throws Exception {
        String draft = read(body(mvc.perform(post("/api/me/mail/drafts").with(as("teacher.demo"))
                .contentType(MediaType.APPLICATION_JSON).content(mail("Brouillon de sortie", "[]")))), "$.id");
        mvc.perform(get("/api/me/mail").with(as("teacher.demo")).param("box", "drafts"))
                .andExpect(jsonPath("$[*].id", hasItem(draft)));
        mvc.perform(delete("/api/me/mail/drafts/" + draft).with(as("teacher.demo"))).andExpect(status().isNoContent());
        mvc.perform(get("/api/me/mail").with(as("teacher.demo")).param("box", "drafts"))
                .andExpect(jsonPath("$[*].id", not(hasItem(draft))));
    }

    @Test
    void formattedTextIsCleanedAndTheSenderSeesWhoReadIt() throws Exception {
        String body = "<p><b>Important</b> <font color=\\\"#e11d48\\\">rouge</font> <a href=\\\"https://unitek.tn\\\">site</a>"
                + "<a href=\\\"javascript:alert(1)\\\">piège</a><script>alert(2)</script></p>";
        String sent = read(body(mvc.perform(post("/api/me/mail").with(as("scolarite.agent"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"subject\": \"Réunion\", \"body\": \"" + body + "\", \"targets\": [\"etu:all\"]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.read").value(0))), "$.id");

        mvc.perform(get("/api/me/mail/" + sent).with(as("student.demo")))
                .andExpect(jsonPath("$.body", org.hamcrest.Matchers.containsString("<b>Important</b>")))
                .andExpect(jsonPath("$.body", org.hamcrest.Matchers.containsString("color=\"#e11d48\"")))
                .andExpect(jsonPath("$.body", org.hamcrest.Matchers.containsString("href=\"https://unitek.tn\"")))
                .andExpect(jsonPath("$.body", not(org.hamcrest.Matchers.containsString("script"))))
                .andExpect(jsonPath("$.body", not(org.hamcrest.Matchers.containsString("javascript"))));
        mvc.perform(get("/api/me/mail").with(as("student.demo")).param("box", "in"))
                .andExpect(jsonPath("$[?(@.id == '" + sent + "')].snippet", hasItem("Important rouge sitepiège")));

        mvc.perform(get("/api/me/mail/" + sent + "/readers").with(as("scolarite.agent")))
                .andExpect(jsonPath("$.read").value(1))
                .andExpect(jsonPath("$.people[?(@.readAt != null)].role", hasItem("etu")));
        mvc.perform(get("/api/me/mail").with(as("scolarite.agent")).param("box", "sent"))
                .andExpect(jsonPath("$[?(@.id == '" + sent + "')].read", hasItem(1)));
        // Only the sender sees who read it.
        mvc.perform(get("/api/me/mail/" + sent + "/readers").with(as("student.demo"))).andExpect(status().isNotFound());
    }

    @Test
    void theAdministrationSeesWhoOpenedAnActualite() throws Exception {
        LocalDate today = LocalDate.now();
        String id = read(body(mvc.perform(post("/api/me/actualites").with(as("superadmin"))
                .contentType(MediaType.APPLICATION_JSON)
                .content(news("Journée sportive", "[\"etu:all\"]", today, today.plusDays(3), false)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.views").value(0))), "$.id");

        mvc.perform(post("/api/me/news/" + id + "/seen").with(as("student.demo"))).andExpect(status().isNoContent());
        mvc.perform(post("/api/me/news/" + id + "/seen").with(as("student.demo"))).andExpect(status().isNoContent());
        // A teacher is not among its recipients: their visit is not counted.
        mvc.perform(post("/api/me/news/" + id + "/seen").with(as("teacher.demo"))).andExpect(status().isNoContent());

        mvc.perform(get("/api/me/actualites/" + id + "/readers").with(as("superadmin")))
                .andExpect(jsonPath("$.read").value(1))
                .andExpect(jsonPath("$.people[?(@.readAt != null)].role", hasItem("etu")))
                .andExpect(jsonPath("$.people[*].role", not(hasItem("ens"))));
        mvc.perform(get("/api/communication/news").with(as("superadmin")))
                .andExpect(jsonPath("$[?(@.id == '" + id + "')].views", hasItem(1)));
        mvc.perform(get("/api/me/actualites/" + id + "/readers").with(as("student.demo"))).andExpect(status().isNotFound());
    }

    private static String news(String title, String targets, LocalDate from, LocalDate to, boolean notify) {
        return """
                {"title": "%s", "body": "Détails à venir.", "targets": %s, "startDate": "%s", "endDate": "%s",
                 "notifyRecipients": %s, "publish": true}
                """.formatted(title, targets, from, to, notify);
    }

    private static String mail(String subject, String targets) {
        return """
                {"subject": "%s", "body": "Bonjour, merci.", "targets": %s}
                """.formatted(subject, targets);
    }

    @Test
    void onlyParticipantsReadADiscussion() throws Exception {
        String studentUserId = signIn("student.demo");
        String conversation = read(body(mvc.perform(post("/api/me/conversations").with(as("teacher.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"userId\": \"" + studentUserId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scope").value("TEACHER_STUDENT"))), "$.id");
        mvc.perform(post("/api/me/conversations/" + conversation + "/messages").with(as("teacher.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"content\": \"Bonjour, votre rapport ?\"}"))
                .andExpect(status().isCreated());

        mvc.perform(get("/api/me/conversations").with(as("student.demo")))
                .andExpect(jsonPath("$[*].id", hasItem(conversation)))
                .andExpect(jsonPath("$[0].otherName").value("TEACHER Demo"));
        mvc.perform(get("/api/me/conversations/" + conversation + "/messages").with(as("student.demo")))
                .andExpect(jsonPath("$[0].content").value("Bonjour, votre rapport ?"));
        mvc.perform(get("/api/me/conversations/" + conversation + "/messages").with(as("scolarite.agent")))
                .andExpect(status().isNotFound());
    }

    @Test
    void enrolledStudentsWriteToTheTeachersAndTheStaff() throws Exception {
        String teacherUserId = signIn("teacher.demo");
        String outsider = signIn("someone.else");
        mvc.perform(get("/api/me/contacts").with(as("student.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.kind == 'TEACHER')].userId", hasItem(teacherUserId)))
                .andExpect(jsonPath("$[*].userId", not(hasItem(outsider))));
        mvc.perform(post("/api/me/conversations").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"userId\": \"" + outsider + "\"}"))
                .andExpect(status().is4xxClientError());
    }
}
