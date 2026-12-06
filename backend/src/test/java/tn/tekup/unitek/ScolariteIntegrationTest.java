package tn.tekup.unitek;

import java.util.UUID;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

class ScolariteIntegrationTest extends IntegrationTest {

    private static final String STUDENT_JSON = """
            {"matricule": "%s", "person": {"firstName": "Amine", "lastName": "Ben Salem", "gender": "MALE",
             "birthDate": "2004-02-10", "email": "amine@test.local"}, "admissionDate": "2024-09-15"}
            """;

    @Test
    void staffCreatesAStudentAddsAGuardianAndEnrollsThem() throws Exception {
        String student = body(mvc.perform(post("/api/scolarite/students").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content(STUDENT_JSON.formatted("T-1001")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("ACTIVE")));
        String studentId = read(student, "$.id");

        mvc.perform(post("/api/scolarite/students").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content(STUDENT_JSON.formatted("T-1001")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("student.matricule"));

        mvc.perform(get("/api/scolarite/students?search=ben salem").with(as("scolarite.agent")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].matricule").value("T-1001"));

        mvc.perform(post("/api/scolarite/students/" + studentId + "/guardians").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"person": {"firstName": "Karim", "lastName": "Ben Salem", "mobile": "+21620000000"},
                                 "kinshipCode": "PERE", "primaryContact": true, "smsOptIn": true}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.kinshipCode").value("PERE"))
                .andExpect(jsonPath("$.primaryContact").value(true));

        String classId = demoClassId();
        mvc.perform(post("/api/scolarite/students/" + studentId + "/enrollments").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"schoolClassId": "%s", "enrollmentType": "NEW", "enrollmentDate": "2026-09-01"}
                                """.formatted(classId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("ENROLLED"))
                .andExpect(jsonPath("$.assignments[0].schoolClassId").value(classId));

        mvc.perform(post("/api/scolarite/students/" + studentId + "/enrollments").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"schoolClassId": "%s", "enrollmentType": "NEW", "enrollmentDate": "2026-09-02"}
                                """.formatted(classId)))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("enrollment.duplicate"));

        // The list filters on schooling: in this class now, assigned or not, and by phone.
        mvc.perform(get("/api/scolarite/students?page=0&matricule=T-1001&classId=" + classId)
                        .with(as("scolarite.agent")))
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/scolarite/students?page=0&matricule=T-1001&assigned=true").with(as("scolarite.agent")))
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/scolarite/students?page=0&matricule=T-1001&assigned=false").with(as("scolarite.agent")))
                .andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get("/api/scolarite/students?page=0&matricule=T-1001&classId=" + UUID.randomUUID())
                        .with(as("scolarite.agent")))
                .andExpect(jsonPath("$.totalElements").value(0));

        // Groups of practical work: the student goes into « Groupe 2 », then out of any group.
        String enrollmentId = read(body(mvc.perform(get("/api/scolarite/students/" + studentId + "/enrollments")
                .with(as("scolarite.agent")))), "$[0].id");
        mvc.perform(put("/api/scolarite/school-classes/" + classId + "/groups").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"groups\": {\"" + enrollmentId + "\": \"Groupe 2\"}}"))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/scolarite/students/" + studentId + "/enrollments").with(as("scolarite.agent")))
                .andExpect(jsonPath("$[0].assignments[0].groupCode").value("Groupe 2"));
        mvc.perform(put("/api/scolarite/school-classes/" + UUID.randomUUID() + "/groups").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"groups\": {\"" + enrollmentId + "\": \"Groupe 1\"}}"))
                .andExpect(jsonPath("$.code").value("enrollment.notInClass"));
        mvc.perform(put("/api/scolarite/school-classes/" + classId + "/groups").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"groups\": {\"" + enrollmentId + "\": \"\"}}"))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/scolarite/students/" + studentId + "/enrollments").with(as("scolarite.agent")))
                .andExpect(jsonPath("$[0].assignments[0].groupCode").doesNotExist());
    }

    @Test
    void studentRequestsADocumentAndStaffProcessIt() throws Exception {
        mvc.perform(get("/api/student/profile").with(as("student.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.student.matricule").value("DEMO-0001"))
                .andExpect(jsonPath("$.currentClass.code").value("ING-5-S-GLSI-B"));

        String types = body(mvc.perform(get("/api/scolarite/document-types").with(as("student.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(11)));
        List<String> transcriptIds = read(types, "$[?(@.code == 'RELEVE_NOTES')].id");
        String transcriptId = transcriptIds.getFirst();

        String request = body(mvc.perform(multipart("/api/student/document-requests").with(as("student.demo"))
                        .param("documentTypeId", transcriptId).param("reason", "Dossier de bourse"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("SUBMITTED"))
                .andExpect(jsonPath("$.matricule").value("DEMO-0001")));
        String requestId = read(request, "$.id");

        mvc.perform(get("/api/scolarite/document-requests?status=SUBMITTED").with(as("scolarite.agent")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[?(@.id == '" + requestId + "')]").exists());

        mvc.perform(patch("/api/scolarite/document-requests/" + requestId + "/status").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"DONE\"}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("documentRequest.transition"));
        mvc.perform(patch("/api/scolarite/document-requests/" + requestId + "/status").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"IN_PROGRESS\"}"))
                .andExpect(status().isOk());
        mvc.perform(patch("/api/scolarite/document-requests/" + requestId + "/status").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"DONE\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DONE"))
                .andExpect(jsonPath("$.processedAt").isNotEmpty());

        mvc.perform(get("/api/student/document-requests").with(as("student.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("DONE"));
    }

    @Test
    void portalUsersCannotOpenBackOfficeScreensAndStaffCannotUseTheStudentPortal() throws Exception {
        mvc.perform(get("/api/scolarite/students").with(as("student.demo"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/scolarite/students").with(as("teacher.demo"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/student/profile").with(as("scolarite.agent"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/scolarite/students").with(as("scolarite.agent"))).andExpect(status().isOk());
    }

    @Test
    void studentChangesTheirOwnDetailsButNotTheirSignInEmail() throws Exception {
        String email = read(body(mvc.perform(get("/api/student/profile").with(as("student.demo")))), "$.student.person.email");
        mvc.perform(put("/api/student/profile").with(as("student.demo")).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"firstName": " Demo ", "lastName": "Student", "email": "autre@test.local",
                                 "mobile": "+216 22 000 111", "birthPlace": "Sousse",
                                 "address": {"line1": "12 rue de Carthage", "city": "Tunis"}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.student.person.firstName").value("Demo"))
                .andExpect(jsonPath("$.student.person.mobile").value("+216 22 000 111"))
                .andExpect(jsonPath("$.student.person.address.city").value("Tunis"))
                .andExpect(jsonPath("$.student.person.email").value(email))
                .andExpect(jsonPath("$.student.matricule").value("DEMO-0001"));
        mvc.perform(put("/api/student/profile").with(as("student.demo")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\": \"\", \"lastName\": \"Student\"}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("student.nameRequired"));
        mvc.perform(put("/api/student/profile").with(as("scolarite.agent")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\": \"X\", \"lastName\": \"Y\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void twoStudentsCannotShareAnEmail() throws Exception {
        String json = """
                {"matricule": "%s", "person": {"firstName": "Nour", "lastName": "Trabelsi", "email": "%s"}}
                """;
        mvc.perform(post("/api/scolarite/students").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.formatted("E-1", "nour@test.local")))
                .andExpect(status().isCreated());
        // Same address, other case: refused.
        mvc.perform(post("/api/scolarite/students").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.formatted("E-2", " Nour@Test.local ")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("student.emailUsed"));
        mvc.perform(post("/api/scolarite/students").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.formatted("E-2", "pas-un-email")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("student.emailInvalid"));
        String other = read(body(mvc.perform(post("/api/scolarite/students").with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.formatted("E-2", "nour2@test.local")))
                .andExpect(status().isCreated())), "$.id");
        // Update: taking another student's address is refused, keeping its own is fine.
        mvc.perform(put("/api/scolarite/students/" + other).with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.formatted("E-2", "nour@test.local")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("student.emailUsed"));
        mvc.perform(put("/api/scolarite/students/" + other).with(as("scolarite.agent"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.formatted("E-2", "nour2@test.local")))
                .andExpect(status().isOk());

        // The list filters on the record's fields too (here the gender, given for neither).
        mvc.perform(get("/api/scolarite/students").param("page", "0").param("q", "Nour Trabelsi").with(as("scolarite.agent")))
                .andExpect(jsonPath("$.totalElements").value(2));
        mvc.perform(get("/api/scolarite/students").param("page", "0").param("q", "Nour Trabelsi")
                        .param("gender", "FEMALE").param("phone", "99 88")
                        .with(as("scolarite.agent")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        // Nationality is matched too (given for neither).
        mvc.perform(get("/api/scolarite/students").param("page", "0").param("q", "Nour Trabelsi")
                        .param("nationality", "zz-none").with(as("scolarite.agent")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
    }
}
