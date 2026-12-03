package tn.tekup.unitek;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tn.tekup.unitek.support.IntegrationTest;

/** The super admin can change every record it can create (the PUT endpoints added for the back office's edit forms). */
class SuperAdminCrudIntegrationTest extends IntegrationTest {

    private ResultActions send(MockHttpServletRequestBuilder request, String json) throws Exception {
        return mvc.perform(request.with(as("superadmin")).contentType(MediaType.APPLICATION_JSON).content(json));
    }

    @Test
    void settingsRecordsCanBeChanged() throws Exception {
        String cycle = body(send(post("/api/parametrage/cycles"), """
                {"code": "CY-T", "name": "Cycle test", "durationYears": 2}""").andExpect(status().isCreated()));
        send(put("/api/parametrage/cycles/" + read(cycle, "$.id")), """
                {"code": "CY-T", "name": "Cycle renommé", "durationYears": 3}""")
                .andExpect(jsonPath("$.name.fr").value("Cycle renommé"))
                .andExpect(jsonPath("$.durationYears").value(3));

        String room = body(send(post("/api/parametrage/rooms"), """
                {"code": "R-T1", "name": "Salle test", "capacity": 30, "roomType": "LAB"}""")
                .andExpect(status().isCreated()));
        send(post("/api/parametrage/rooms"), """
                {"code": "r-t1", "name": "Doublon"}""").andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("room.duplicate"));
        send(put("/api/parametrage/rooms/" + read(room, "$.id")), """
                {"code": "R-T1", "name": "Salle renommée", "capacity": 40, "roomType": "LAB"}""")
                .andExpect(jsonPath("$.capacity").value(40))
                .andExpect(jsonPath("$.recordNumber").value((Number) read(room, "$.recordNumber")));

        String year = body(send(post("/api/parametrage/academic-years"), """
                {"code": "2001-2002", "startDate": "2001-09-01", "endDate": "2002-06-30",
                 "periods": [{"code": "S1", "name": "Semestre 1", "startDate": "2001-09-01", "endDate": "2002-01-31"}]}""")
                .andExpect(status().isCreated()));
        send(put("/api/parametrage/academic-years/" + read(year, "$.id")), """
                {"code": "2001-2002", "startDate": "2001-09-15", "endDate": "2002-07-15",
                 "periods": [{"code": "S1", "name": "Semestre un", "startDate": "2001-09-15", "endDate": "2002-01-31"},
                             {"code": "S2", "name": "Semestre 2", "startDate": "2002-02-01", "endDate": "2002-07-15"}]}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startDate").value("2001-09-15"));
        send(put("/api/parametrage/academic-years/" + read(year, "$.id")), """
                {"code": "2001-2002", "startDate": "2002-09-01", "endDate": "2001-09-01"}""")
                .andExpect(jsonPath("$.code").value("academicYear.dates"));
    }

    @Test
    void teacherCompanyNewsAndCampusRecordsCanBeChanged() throws Exception {
        String teacher = body(send(post("/api/pedagogie/teachers"), """
                {"person": {"firstName": "Hela", "lastName": "Test"}, "employeeNumber": "T-CRUD",
                 "gradeCode": "MA", "employmentType": "PERMANENT"}""").andExpect(status().isCreated()));
        send(put("/api/pedagogie/teachers/" + read(teacher, "$.id")), """
                {"person": {"firstName": "Hela", "lastName": "Renommée"}, "employeeNumber": "T-CRUD",
                 "gradeCode": "MA", "employmentType": "PERMANENT", "statutoryHours": 12}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.person.lastName").value("Renommée"));

        String company = body(send(post("/api/stages/companies"), """
                {"name": "Société test", "sector": "IT", "partner": false}""").andExpect(status().isCreated()));
        send(put("/api/stages/companies/" + read(company, "$.id")), """
                {"name": "Société renommée", "sector": "Banque", "partner": true}""")
                .andExpect(jsonPath("$.name").value("Société renommée"));

        String news = body(send(post("/api/me/actualites"), """
                {"title": "Brouillon", "body": "Texte", "targets": ["etu:all"]}""").andExpect(status().isCreated()));
        send(put("/api/me/actualites/" + read(news, "$.id")), """
                {"title": "Titre corrigé", "body": "Texte", "targets": ["etu:all", "ens:all"]}""")
                .andExpect(jsonPath("$.title").value("Titre corrigé"))
                .andExpect(jsonPath("$.targets.length()").value(2));

        LocalDate day = LocalDate.now().plusDays(40);
        String menu = body(send(post("/api/vie-etablissement/canteen-menus"),
                "{\"menuDate\": \"" + day + "\", \"mealType\": \"LUNCH\", \"items\": \"Couscous\", \"price\": 1.5}")
                .andExpect(status().isCreated()));
        send(post("/api/vie-etablissement/canteen-menus"),
                "{\"menuDate\": \"" + day + "\", \"mealType\": \"DINNER\", \"items\": \"Soupe\"}")
                .andExpect(status().isCreated());
        send(put("/api/vie-etablissement/canteen-menus/" + read(menu, "$.id")),
                "{\"menuDate\": \"" + day + "\", \"mealType\": \"DINNER\", \"items\": \"Couscous\"}")
                .andExpect(jsonPath("$.code").value("canteen.menuExists"));
        send(put("/api/vie-etablissement/canteen-menus/" + read(menu, "$.id")),
                "{\"menuDate\": \"" + day + "\", \"mealType\": \"LUNCH\", \"items\": \"Poisson\"}")
                .andExpect(jsonPath("$.items").value("Poisson"));

        String point = body(send(post("/api/vie-etablissement/access-points"), """
                {"code": "AP-T", "name": "Portail test"}""").andExpect(status().isCreated()));
        send(put("/api/vie-etablissement/access-points/" + read(point, "$.id")), """
                {"code": "AP-T2", "name": "Portail nord"}""").andExpect(jsonPath("$.code").value("AP-T2"));

        String survey = body(send(post("/api/vie-etablissement/surveys"), """
                {"title": "Avis", "audience": "STUDENTS", "anonymous": true,
                 "questions": [{"text": "Note ?", "questionType": "RATING", "required": true}]}""")
                .andExpect(status().isCreated()));
        send(put("/api/vie-etablissement/surveys/" + read(survey, "$.id")), """
                {"title": "Avis du semestre", "audience": "STUDENTS", "anonymous": true,
                 "questions": [{"text": "Note ?", "questionType": "RATING", "required": true},
                               {"text": "Remarques", "questionType": "TEXT", "required": false}]}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Avis du semestre"));

        String closure = body(send(post("/api/emploidutemps/calendar-closures"), """
                {"label": "Fermeture test", "closureType": "OTHER", "startDate": "2090-03-01", "endDate": "2090-03-02"}""")
                .andExpect(status().isCreated()));
        send(put("/api/emploidutemps/calendar-closures/" + read(closure, "$.id")), """
                {"label": "Fermeture prolongée", "closureType": "VACATION", "startDate": "2090-03-01", "endDate": "2090-03-05"}""")
                .andExpect(jsonPath("$.endDate").value("2090-03-05"));
    }

    @Test
    void customRolesCanBeRenamedAndDeletedButNotBuiltInOnes() throws Exception {
        String role = body(send(post("/api/administration/roles"), """
                {"name": "Rôle test", "description": "Essai"}""").andExpect(status().isCreated()));
        String id = read(role, "$.id");
        send(put("/api/administration/roles/" + id), """
                {"name": "Rôle renommé", "description": "Essai"}""").andExpect(jsonPath("$.name").value("Rôle renommé"));
        mvc.perform(delete("/api/administration/roles/" + id).with(as("superadmin"))).andExpect(status().isNoContent());
        // The name is free again.
        send(post("/api/administration/roles"), """
                {"name": "Rôle renommé"}""").andExpect(status().isCreated());

        List<String> builtIn = read(body(mvc.perform(get("/api/administration/roles").with(as("superadmin")))),
                "$[?(@.systemRole == true)].id");
        mvc.perform(delete("/api/administration/roles/" + builtIn.getFirst()).with(as("superadmin")))
                .andExpect(jsonPath("$.code").value("role.system"));

        String type = body(send(post("/api/scolarite/document-types"), """
                {"code": "ATT-T", "label": "Attestation test", "language": "FR"}""").andExpect(status().isCreated()));
        send(put("/api/scolarite/document-types/" + read(type, "$.id")), """
                {"code": "ATT-T", "label": "Attestation test", "language": "FR", "active": false}""")
                .andExpect(status().isOk());
        mvc.perform(get("/api/scolarite/document-types?code=ATT-T").with(as("superadmin")))
                .andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/scolarite/document-types?code=ATT-T&active=false").with(as("superadmin")))
                .andExpect(jsonPath("$.length()").value(1));
    }
}
