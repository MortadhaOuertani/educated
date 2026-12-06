package tn.tekup.unitek;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;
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
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import tn.tekup.unitek.support.IntegrationTest;

class StagesIntegrationTest extends IntegrationTest {

    @Test
    void internshipGoesFromDeclarationToPublishedDefense() throws Exception {
        String options = body(mvc.perform(get("/api/student/internship-options").with(as("student.demo")))
                .andExpect(status().isOk()));
        List<String> pfe = read(options, "$.natures[?(@.code == 'PFE')].id");
        String teacherId = read(body(mvc.perform(get("/api/teacher/profile").with(as("teacher.demo")))), "$.id");

        String declaration = """
                {"natureId": "%s", "newCompany": {"name": "Vermeg", "sector": "Logiciel"},
                 "supervisor": {"firstName": "Leila", "lastName": "Haddad", "email": "leila@test.local",
                                "phone": "+216 71 000 000"},
                 "title": "Plateforme de gestion scolaire", "startDate": "2027-02-01", "endDate": "%s",
                 "academicSupervisorId": "%s"}
                """;
        // No request session open for the 5th year: the student cannot declare yet.
        mvc.perform(post("/api/student/internships").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(declaration.formatted(pfe.getFirst(), "2027-06-30", teacherId)))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("internship.noCampaign"));
        openCampaign("PFE 2026-2027", 5, pfe.getFirst(), LocalDate.now().minusDays(1), LocalDate.now().plusDays(30));
        mvc.perform(get("/api/student/internship-options").with(as("student.demo")))
                .andExpect(jsonPath("$.yearNumber").value(5))
                .andExpect(jsonPath("$.openCampaigns[?(@.natureCode == 'PFE')]").isNotEmpty());
        mvc.perform(post("/api/student/internships").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(declaration.formatted(pfe.getFirst(), "2027-03-01", teacherId)))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("internship.duration"));
        String internship = body(mvc.perform(post("/api/student/internships").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(declaration.formatted(pfe.getFirst(), "2027-06-30", teacherId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING_APPROVAL"))
                .andExpect(jsonPath("$.companyName").value("Vermeg"))
                .andExpect(jsonPath("$.referenceNumber").value(org.hamcrest.Matchers.startsWith("STG-2026-"))));
        String internshipId = read(internship, "$.id");

        // Approved with the supervisor the student chose.
        mvc.perform(post("/api/stages/internships/" + internshipId + "/approve").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.academicSupervisorName").value("TEACHER Demo"));

        // A vacataire is paid for each PFE student he supervises, in the month the internship is approved
        // (350 TND for the demo grade).
        setEmploymentType(teacherId, "PERMANENT", "VISITING");
        String statement = "/api/finances/statements/" + teacherId + "/" + java.time.YearMonth.now();
        boolean approvedHere = !"APPROVED".equals(read(body(mvc.perform(get(statement).with(as("superadmin")))),
                "$.status"));
        if (approvedHere) {
            // Only approved months are paid: the Super Admin validates it for the teacher, then approves it.
            if (!"TEACHER_APPROVED".equals(read(body(mvc.perform(get(statement).with(as("superadmin")))),
                    "$.status"))) {
                mvc.perform(post(statement + "/teacher-approve").with(as("superadmin"))).andExpect(status().isOk());
            }
            mvc.perform(post(statement + "/approve").with(as("superadmin"))).andExpect(status().isOk());
        }
        try {
            String day = LocalDate.now().toString();
            String fees = body(mvc.perform(post("/api/finances/teacher-payments").with(as("superadmin"))
                            .contentType(MediaType.APPLICATION_JSON).content("{\"teacherId\": \"" + teacherId
                                    + "\", \"from\": \"" + day + "\", \"to\": \"" + day + "\"}"))
                    .andExpect(status().isCreated()));
            List<String> kinds = read(fees, "$.lines[?(@.sourceId == '" + internshipId + "')].kind");
            List<Double> amounts = read(fees, "$.lines[?(@.sourceId == '" + internshipId + "')].amount");
            assertThat(kinds).containsExactly("SUPERVISION");
            assertThat(amounts).containsExactly(350.0);
            mvc.perform(post("/api/finances/teacher-payments/" + read(fees, "$.id") + "/cancel")
                    .with(as("superadmin"))).andExpect(status().isOk());
            if (approvedHere) {
                mvc.perform(post(statement + "/disapprove").with(as("superadmin"))).andExpect(status().isOk());
            }
        } finally {
            setEmploymentType(teacherId, "VISITING", "PERMANENT");
        }

        LocalDate today = LocalDate.now();
        String session = body(mvc.perform(post("/api/stages/defense-sessions").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"name": "Session PFE", "academicYearId": "%s", "startDate": "%s", "endDate": "%s",
                                 "requestsOpenFrom": "%s", "requestsOpenTo": "%s"}
                                """.formatted(currentYearId(), today.plusDays(10), today.plusDays(20),
                                today.minusDays(1), today.plusDays(5))))
                .andExpect(status().isCreated()));
        String sessionId = read(session, "$.id");

        // PFE: the student asks their supervisor for the authorization, who gives it; then they request a defense.
        String defenseRequest = "{\"defenseSessionId\": \"" + sessionId + "\"}";
        mvc.perform(post("/api/student/internships/" + internshipId + "/defense-request").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content(defenseRequest))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("internship.transition"));
        mvc.perform(post("/api/student/internships/" + internshipId + "/authorization-request").with(as("student.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authorizationRequestedAt").isNotEmpty());
        mvc.perform(post("/api/teacher/internships/" + internshipId + "/authorize-defense").with(as("teacher.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("AUTHORIZED_BY_SUPERVISOR"));
        mvc.perform(post("/api/student/internships/" + internshipId + "/defense-request").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content(defenseRequest))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("internship.reportMissing"));
        when(fileStorage.store(any(), anyLong(), any())).thenReturn(UUID.randomUUID());
        mvc.perform(multipart("/api/student/internships/" + internshipId + "/documents").with(as("student.demo"))
                        .file(new MockMultipartFile("file", "rapport.pdf", "application/pdf", "pdf".getBytes()))
                        .param("documentType", "REPORT"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.documents[0].documentType").value("REPORT"));
        mvc.perform(post("/api/student/internships/" + internshipId + "/defense-request").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content(defenseRequest))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DEFENSE_REQUESTED"));

        mvc.perform(post("/api/stages/internships/" + internshipId + "/authorize-defense").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("AUTHORIZED_TO_DEFEND"));

        String jury = """
                {"defenseSessionId": "%s", "code": "%s", "juryDate": "%s", "members": [
                 {"teacherId": "%s", "role": "PRESIDENT"}, {"externalName": "Leila Haddad", "role": "%s"}]}
                """;
        mvc.perform(post("/api/stages/juries").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content(jury.formatted(sessionId, "J-01", today.plusDays(12), teacherId, "PRESIDENT")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("jury.president"));
        String juryId = read(body(mvc.perform(post("/api/stages/juries").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jury.formatted(sessionId, "J-01", today.plusDays(12), teacherId, "SUPERVISOR")))
                .andExpect(status().isCreated())), "$.id");
        mvc.perform(put("/api/stages/juries/" + juryId).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content(jury.formatted(sessionId, "J-01", today.plusDays(13), teacherId, "SUPERVISOR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.juryDate").value(today.plusDays(13).toString()));
        mvc.perform(put("/api/stages/defense-sessions/" + sessionId).with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"name": "Session PFE juin", "academicYearId": "%s", "startDate": "%s", "endDate": "%s"}
                                """.formatted(currentYearId(), today.plusDays(10), today.plusDays(20))))
                .andExpect(jsonPath("$.name").value("Session PFE juin"));

        String defenseId = read(body(mvc.perform(post("/api/stages/defenses").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"internshipId": "%s", "juryId": "%s", "startTime": "09:00", "endTime": "10:00"}
                                """.formatted(internshipId, juryId)))
                .andExpect(status().isCreated())), "$.id");
        mvc.perform(put("/api/stages/defenses/" + defenseId).with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"internshipId": "%s", "juryId": "%s", "startTime": "10:00", "endTime": "11:00"}
                                """.formatted(internshipId, juryId)))
                .andExpect(status().isOk());
        mvc.perform(patch("/api/stages/defenses/" + defenseId + "/grade").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"grade\": 15.5}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mention").value("Bien"));
        // The office adds its own mention and the jury picks it instead of the one the grade suggests.
        String mentionId = read(body(mvc.perform(post("/api/stages/mentions").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"label\": \"Félicitations du jury\"}"))
                .andExpect(status().isCreated())), "$.id");
        mvc.perform(post("/api/stages/mentions").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"label\": \"bien\", \"minGrade\": 13}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("defenseMention.label"));
        mvc.perform(patch("/api/stages/defenses/" + defenseId + "/grade").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"grade\": 15.5, \"mentionId\": \"%s\"}".formatted(mentionId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mention").value("Félicitations du jury"));

        mvc.perform(get("/api/student/internships").with(as("student.demo")))
                .andExpect(jsonPath("$[0].status").value("DEFENDED"))
                .andExpect(jsonPath("$[0].defense.grade").doesNotExist());
        // No validation without the internship certificate: the office uploads it (a second upload replaces it).
        mvc.perform(post("/api/stages/defenses/" + defenseId + "/publish").with(as("superadmin")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("internship.certificateMissing"));
        for (int i = 0; i < 2; i++) {
            mvc.perform(multipart("/api/stages/internships/" + internshipId + "/documents").with(as("superadmin"))
                            .file(new MockMultipartFile("file", "attestation.pdf", "application/pdf", "pdf".getBytes()))
                            .param("documentType", "CERTIFICATE"))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.documents.length()").value(2));
        }
        mvc.perform(post("/api/stages/defenses/" + defenseId + "/publish").with(as("superadmin")))
                .andExpect(status().isOk());
        mvc.perform(get("/api/student/internships").with(as("student.demo")))
                .andExpect(jsonPath("$[0].status").value("VALIDATED"))
                .andExpect(jsonPath("$[0].defense.grade").value(15.5))
                .andExpect(jsonPath("$[0].history.length()").value(7));
        mvc.perform(get("/api/teacher/juries").with(as("teacher.demo")))
                .andExpect(jsonPath("$[0].defenses[0].mention").value("Félicitations du jury"));
    }

    @Test
    void aRequestIsChangedThenHandedToAPermanentTeacherWhoApprovesIt() throws Exception {
        String options = body(mvc.perform(get("/api/student/internship-options").with(as("student.demo"))));
        String initiation = read(options, "$.natures[?(@.code == 'STAGE-INITIATION')].id", 0);
        String campaignId = openCampaign("Initiation", 5, initiation, LocalDate.now().minusDays(2),
                LocalDate.now().plusDays(2));
        String request = """
                {"natureId": "%s", "newCompany": {"name": "Sofrecom"}, "title": "%s",
                 "startDate": "2027-07-01", "endDate": "%s"}
                """;
        mvc.perform(post("/api/student/internships").with(as("student.demo")).contentType(MediaType.APPLICATION_JSON)
                        .content(request.formatted(initiation, "Réseau", "2027-07-10")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("internship.duration"));
        String id = read(body(mvc.perform(post("/api/student/internships").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request.formatted(initiation, "Réseau", "2027-07-31")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.campaignName").value("Initiation"))), "$.id");
        // The student changes it while it waits.
        mvc.perform(put("/api/student/internships/" + id).with(as("student.demo")).contentType(MediaType.APPLICATION_JSON)
                        .content(request.formatted(initiation, "Supervision réseau", "2027-07-31")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Supervision réseau"));

        String teacherId = read(body(mvc.perform(get("/api/teacher/profile").with(as("teacher.demo")))), "$.id");
        String assign = "{\"internshipIds\": [\"" + id + "\"], \"teacherIds\": [\"" + teacherId + "\"]}";
        // Not while the session is open.
        mvc.perform(post("/api/stages/internships/assign").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content(assign))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("internship.campaignOpen"));
        mvc.perform(put("/api/stages/campaigns/" + campaignId).with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(campaign("Initiation", 5, initiation,
                                LocalDate.now().minusDays(5), LocalDate.now().minusDays(1))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("CLOSED"))
                .andExpect(jsonPath("$.requests").value(1));
        mvc.perform(post("/api/stages/internships/assign").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content(assign))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].followUpTeacherName").value("TEACHER Demo"));
        mvc.perform(get("/api/teacher/internships").with(as("teacher.demo")))
                .andExpect(jsonPath("$[?(@.id == '" + id + "')]").isNotEmpty());
        mvc.perform(get("/api/me/notifications").with(as("teacher.demo")))
                .andExpect(jsonPath("$[?(@.title == 'Demandes de stage')]").isNotEmpty());
        // The teacher approves it and supervises it; the student can no longer change it.
        mvc.perform(post("/api/teacher/internships/" + id + "/approve").with(as("teacher.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.academicSupervisorName").value("TEACHER Demo"));
        mvc.perform(put("/api/student/internships/" + id).with(as("student.demo")).contentType(MediaType.APPLICATION_JSON)
                        .content(request.formatted(initiation, "Autre", "2027-07-31")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("internship.locked"));
        // The office corrects the status; a refusal needs its reason.
        mvc.perform(post("/api/stages/internships/" + id + "/status").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"REFUSED\"}"))
                .andExpect(jsonPath("$.code").value("internship.reason"));
        mvc.perform(post("/api/stages/internships/" + id + "/status").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"PENDING_APPROVAL\", \"comment\": \"Convention à revoir\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING_APPROVAL"));
        // A session with requests is not deleted.
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/api/archive/InternshipCampaign/" + campaignId).with(as("superadmin")))
                .andExpect(jsonPath("$.code").value("internshipCampaign.used"));
    }

    private String campaign(String name, int year, String natureId, LocalDate opensOn, LocalDate closesOn)
            throws Exception {
        return """
                {"name": "%s", "academicYearId": "%s", "yearNumber": %d, "natureId": "%s",
                 "opensOn": "%s", "closesOn": "%s"}
                """.formatted(name, currentYearId(), year, natureId, opensOn, closesOn);
    }

    private String openCampaign(String name, int year, String natureId, LocalDate opensOn, LocalDate closesOn)
            throws Exception {
        return read(body(mvc.perform(post("/api/stages/campaigns").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(campaign(name, year, natureId, opensOn, closesOn)))
                .andExpect(status().isCreated())), "$.id");
    }

    private static String read(String json, String path, int index) {
        List<String> values = read(json, path);
        return values.get(index);
    }

    @Test
    void onlyTheInternshipOfficeApprovesInternships() throws Exception {
        mvc.perform(get("/api/stages/internships").with(as("teacher.demo"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/stages/internships").with(as("student.demo"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/teacher/internships").with(as("student.demo"))).andExpect(status().isForbidden());
    }
}
