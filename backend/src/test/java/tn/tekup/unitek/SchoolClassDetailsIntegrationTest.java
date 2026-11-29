package tn.tekup.unitek;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

class SchoolClassDetailsIntegrationTest extends IntegrationTest {

    @Test
    void aClassKeepsItsHeadTeacherRoomExternalIdAndState() throws Exception {
        String classId = demoClassId();
        String code = read(body(mvc.perform(get("/api/parametrage/school-classes/" + classId).with(as("superadmin")))),
                "$.code");
        String roomId = read(body(mvc.perform(get("/api/parametrage/rooms").with(as("superadmin")))), "$[0].id");
        String teacherId = read(body(mvc.perform(get("/api/pedagogie/teachers").with(as("superadmin")))), "$[0].id");

        String body = "{\"code\": \"" + code + "\", \"name\": \"Classe test\", \"capacity\": 30,"
                + " \"headTeacherId\": \"" + teacherId + "\", \"defaultRoomId\": \"" + roomId + "\","
                + " \"externalId\": \"EXT-42\", \"active\": false}";
        mvc.perform(put("/api/parametrage/school-classes/" + classId).with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk());
        mvc.perform(get("/api/parametrage/school-classes/" + classId).with(as("superadmin")))
                .andExpect(jsonPath("$.headTeacherId").value(teacherId))
                .andExpect(jsonPath("$.defaultRoomId").value(roomId))
                .andExpect(jsonPath("$.externalId").value("EXT-42"))
                .andExpect(jsonPath("$.active").value(false));
        // Back as it was, for the other tests.
        mvc.perform(put("/api/parametrage/school-classes/" + classId).with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(body.replace("\"active\": false",
                                "\"active\": true")))
                .andExpect(jsonPath("$.active").value(true));
    }
}
