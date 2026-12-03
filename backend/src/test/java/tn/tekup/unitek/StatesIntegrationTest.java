package tn.tekup.unitek;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tn.tekup.unitek.support.IntegrationTest;

/** Activate, deactivate, close, reopen, unpublish (PUT /api/states/{type}/{id}) and the rows the back office deletes. */
class StatesIntegrationTest extends IntegrationTest {

    private ResultActions send(MockHttpServletRequestBuilder request, String json) throws Exception {
        return mvc.perform(request.with(as("superadmin")).contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private ResultActions state(String type, String id, String action) throws Exception {
        return send(put("/api/states/" + type + "/" + id), "{\"action\": \"" + action + "\"}");
    }

    private String create(String path, String json) throws Exception {
        return read(body(send(post(path), json).andExpect(status().isCreated())), "$.id");
    }

    @Test
    void recordsAreDeactivatedAndActivatedAgain() throws Exception {
        String id = create("/api/parametrage/diplomas", "{\"code\": \"DIP-ST\", \"name\": \"Diplôme état\"}");
        state("Diploma", id, "DEACTIVATE").andExpect(status().isNoContent());
        mvc.perform(get("/api/parametrage/diplomas").with(as("superadmin")))
                .andExpect(jsonPath("$[?(@.id == '" + id + "')].active").value(false));
        state("Diploma", id, "ACTIVATE").andExpect(status().isNoContent());
        mvc.perform(get("/api/parametrage/diplomas").with(as("superadmin")))
                .andExpect(jsonPath("$[?(@.id == '" + id + "')].active").value(true));
        state("Payment", id, "DEACTIVATE").andExpect(jsonPath("$.code").value("state.notAllowed"));
        state("Diploma", id, "EXPLODE").andExpect(jsonPath("$.code").value("state.notAllowed"));
    }

    @Test
    void aDeletedRecordGivesItsCodeBack() throws Exception {
        String json = "{\"code\": \"1990-1991\", \"startDate\": \"1990-09-01\", \"endDate\": \"1991-06-30\"}";
        String year = create("/api/parametrage/academic-years", json);
        mvc.perform(delete("/api/archive/AcademicYear/" + year).with(as("superadmin"))).andExpect(status().isNoContent());
        create("/api/parametrage/academic-years", json);
    }

    @Test
    void theRightOnTheTypeIsNeeded() throws Exception {
        String id = create("/api/parametrage/diplomas", "{\"code\": \"DIP-R\", \"name\": \"Diplôme droit\"}");
        mvc.perform(put("/api/states/Diploma/" + id).with(as("student.demo")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"action\": \"DEACTIVATE\"}")).andExpect(status().isForbidden());
    }

    @Test
    void aYearIsClosedAndReopenedButNotTheCurrentOne() throws Exception {
        String id = create("/api/parametrage/academic-years",
                "{\"code\": \"1998-1999\", \"startDate\": \"1998-09-01\", \"endDate\": \"1999-06-30\"}");
        state("AcademicYear", id, "REOPEN").andExpect(jsonPath("$.code").value("academicYear.notClosed"));
        state("AcademicYear", id, "CLOSE").andExpect(status().isNoContent());
        send(post("/api/parametrage/academic-years/" + id + "/open"), "{}")
                .andExpect(jsonPath("$.code").value("academicYear.closed"));
        state("AcademicYear", id, "REOPEN").andExpect(status().isNoContent());
        String years = body(mvc.perform(get("/api/parametrage/academic-years").with(as("superadmin"))));
        java.util.List<String> current = read(years, "$[?(@.current == true)].id");
        state("AcademicYear", current.getFirst(), "CLOSE").andExpect(jsonPath("$.code").value("academicYear.current"));
    }

    @Test
    void aNewsIsTakenBackToDraft() throws Exception {
        String draft = "{\"title\": \"Info\", \"body\": \"Texte\", \"targets\": [\"etu:all\"], \"startDate\": \""
                + java.time.LocalDate.now() + "\", \"endDate\": \"" + java.time.LocalDate.now().plusDays(3) + "\"";
        String id = create("/api/me/actualites", draft + "}");
        state("News", id, "UNPUBLISH").andExpect(jsonPath("$.code").value("news.notPublished"));
        send(put("/api/me/actualites/" + id), draft + ", \"publish\": true}").andExpect(status().isOk());
        state("News", id, "UNPUBLISH").andExpect(status().isNoContent());
        send(put("/api/me/actualites/" + id), draft + ", \"publish\": true}")
                .andExpect(jsonPath("$.state").value("LIVE"));
    }

    @Test
    void onlyAStudentWithoutHistoryIsDeletedAndTheMatriculeIsFreeAgain() throws Exception {
        String student = "{\"matricule\": \"DEL-1\", \"person\": {\"firstName\": \"Test\", \"lastName\": \"Erreur\"}}";
        String id = create("/api/scolarite/students", student);
        mvc.perform(delete("/api/archive/Student/" + id).with(as("superadmin"))).andExpect(status().isNoContent());
        create("/api/scolarite/students", student);

        String years = body(mvc.perform(get("/api/parametrage/academic-years").with(as("superadmin"))));
        java.util.List<String> current = read(years, "$[?(@.current == true)].id");
        String rows = body(mvc.perform(get("/api/scolarite/enrollments").param("academicYearId", current.getFirst())
                .with(as("superadmin"))));
        String enrollment = read(rows, "$[0].id");
        String enrolled = read(rows, "$[0].studentId");
        mvc.perform(delete("/api/archive/Student/" + enrolled).with(as("superadmin")))
                .andExpect(jsonPath("$.code").value("student.used"));

        state("Enrollment", enrollment, "RESTORE").andExpect(jsonPath("$.code").value("enrollment.notCancelled"));
        state("Enrollment", enrollment, "CANCEL").andExpect(status().isNoContent());
        state("Enrollment", enrollment, "RESTORE").andExpect(status().isNoContent());
        mvc.perform(get("/api/scolarite/enrollments").param("academicYearId", current.getFirst()).with(as("superadmin")))
                .andExpect(jsonPath("$[?(@.id == '" + enrollment + "')].status").value("ENROLLED"))
                .andExpect(jsonPath("$[?(@.id == '" + enrollment + "')].schoolClassId").isNotEmpty());
    }

    @Test
    void evaluationsListEveryGridOfTheirPeriods() throws Exception {
        String years = body(mvc.perform(get("/api/parametrage/academic-years").with(as("superadmin"))));
        java.util.List<String> periods = read(years, "$[?(@.current == true)].periods[*].id");
        mvc.perform(get("/api/examens/evaluations").param("academicPeriodIds", periods.toArray(String[]::new))
                .with(as("superadmin"))).andExpect(status().isOk()).andExpect(jsonPath("$").isArray());
        mvc.perform(get("/api/examens/evaluations").param("academicPeriodIds", periods.toArray(String[]::new))
                .with(as("student.demo"))).andExpect(status().isForbidden());
    }

    @Test
    void anAccountIsDeletedAndItsUsernameIsFreeAgain() throws Exception {
        UUID signIn = UUID.randomUUID();
        when(keycloakAccounts.create(any(), any(), any(), any(), any())).thenReturn(signIn, UUID.randomUUID());
        String json = """
                {"username": "del.test", "email": "del@test.local", "firstName": "Del", "lastName": "Test",
                 "personType": "STAFF"}""";
        String id = read(body(send(post("/api/administration/users"), json).andExpect(status().isCreated())), "$.user.id");
        mvc.perform(delete("/api/administration/users/" + id).with(as("student.demo"))).andExpect(status().isForbidden());
        mvc.perform(delete("/api/administration/users/" + signIn("superadmin")).with(as("superadmin")))
                .andExpect(jsonPath("$.code").value("user.selfChange"));
        mvc.perform(delete("/api/administration/users/" + id).with(as("superadmin"))).andExpect(status().isNoContent());
        verify(keycloakAccounts).delete(signIn);
        mvc.perform(get("/api/administration/users/" + id).with(as("superadmin"))).andExpect(status().isNotFound());
        mvc.perform(get("/api/administration/users").with(as("superadmin"))).andExpect(status().isOk());
        send(post("/api/administration/users"), json).andExpect(status().isCreated());
    }

    @Test
    void aMessageIsTakenBackFromTheInboxes() throws Exception {
        signIn("student.demo");
        String id = create("/api/communication/messages",
                "{\"subject\": \"À retirer\", \"body\": \"Texte\", \"audience\": \"STUDENTS\"}");
        mvc.perform(get("/api/me/messages").with(as("student.demo")))
                .andExpect(jsonPath("$[?(@.subject == 'À retirer')]").isNotEmpty());
        mvc.perform(delete("/api/communication/messages/" + id).with(as("superadmin"))).andExpect(status().isNoContent());
        mvc.perform(get("/api/me/messages").with(as("student.demo"))).andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.subject == 'À retirer')]").isEmpty());
        mvc.perform(get("/api/communication/messages").with(as("superadmin"))).andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '" + id + "')]").isEmpty());
    }

    @Test
    void aGuardianKeepsTheirWorkDetailsAndIsRemoved() throws Exception {
        String student = create("/api/scolarite/students",
                "{\"matricule\": \"GUA-1\", \"person\": {\"firstName\": \"Test\", \"lastName\": \"Parent\"}}");
        String url = "/api/scolarite/students/" + student + "/guardians";
        String kinship = read(body(mvc.perform(get("/api/scolarite/kinships").with(as("superadmin")))), "$[0].code");
        send(post(url), """
                {"person": {"firstName": "Ali", "lastName": "Test"}, "employer": "STEG", "kinshipCode": "%s"}
                """.formatted(kinship)).andExpect(status().isCreated());
        String links = body(mvc.perform(get(url).with(as("superadmin"))));
        String guardian = read(links, "$[0].guardianId");
        mvc.perform(get(url).with(as("superadmin"))).andExpect(jsonPath("$[0].employer").value("STEG"));
        mvc.perform(delete(url + "/" + guardian).with(as("superadmin"))).andExpect(status().isNoContent());
        mvc.perform(get(url).with(as("superadmin"))).andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void anInternshipNatureIsCreatedChangedAndDeletedUnlessUsed() throws Exception {
        String json = "{\"code\": \"NAT-T\", \"label\": \"Stage test\", \"requiresDefense\": false, \"minWeeks\": 2}";
        String id = create("/api/stages/natures", json);
        send(post("/api/stages/natures"), json).andExpect(jsonPath("$.code").value("internshipNature.code"));
        send(put("/api/stages/natures/" + id), json.replace("Stage test", "Stage changé"))
                .andExpect(jsonPath("$.label.fr").value("Stage changé"));
        mvc.perform(delete("/api/archive/InternshipNature/" + id).with(as("superadmin"))).andExpect(status().isNoContent());
        create("/api/stages/natures", json);
    }

    @Test
    void theEstablishmentsNameAndLogoAreChangedByTheAdministration() throws Exception {
        String before = read(body(mvc.perform(get("/api/parametrage/establishments").with(as("superadmin")))), "$[0].name.fr");
        String json = "{\"name\": \"École test\", \"email\": \"contact@test.local\"}";
        mvc.perform(put("/api/parametrage/establishment").with(as("student.demo")).contentType(MediaType.APPLICATION_JSON)
                .content(json)).andExpect(status().isForbidden());
        send(put("/api/parametrage/establishment"), json).andExpect(jsonPath("$.name.fr").value("École test"));
        UUID file = UUID.randomUUID();
        when(fileStorage.store(any(org.springframework.web.multipart.MultipartFile.class), anyLong(), any())).thenReturn(file);
        when(fileStorage.imageUrl(eq(file), any())).thenReturn(java.util.Optional.of("http://files/logo.png"));
        mvc.perform(multipart("/api/parametrage/establishment/logo")
                .file(new MockMultipartFile("file", "logo.png", "image/png", new byte[] {1})).with(as("superadmin")))
                .andExpect(jsonPath("$.logoUrl").value("http://files/logo.png"));
        mvc.perform(get("/api/parametrage/establishments").with(as("student.demo")))
                .andExpect(jsonPath("$[0].logoUrl").value("http://files/logo.png"));
        mvc.perform(delete("/api/parametrage/establishment/logo").with(as("superadmin")))
                .andExpect(jsonPath("$.logoUrl").isEmpty());
        send(put("/api/parametrage/establishment"), "{\"name\": \"" + before + "\"}").andExpect(status().isOk());
    }
}
