package tn.tekup.unitek;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

class TeacherGradeIntegrationTest extends IntegrationTest {

    @Test
    void aTeacherTakesTheHourlyRateOfTheirGradeAndAUsedGradeStays() throws Exception {
        String gradeId = read(body(mvc.perform(post("/api/pedagogie/teacher-grades").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\": \"MT\", \"label\": {\"fr\": \"Maître technologue\"}, \"hourlyRate\": 55,"
                                + " \"eveningHourlyRate\": 65, \"supervisionRate\": 120, \"studentsToSupervise\": 12,"
                                + " \"semesterHours\": 294}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.hourlyRate").value(55))), "$.id");

        mvc.perform(post("/api/pedagogie/teachers").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"person\": {\"firstName\": \"Ramzi\", \"lastName\": \"BELLAZREG\"},"
                                + " \"gradeCode\": \"MT\", \"employmentType\": \"PERMANENT\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.hourlyRate.amount").value(55))
                .andExpect(jsonPath("$.hourlyRate.currency").value("TND"))
                .andExpect(jsonPath("$.eveningHourlyRate").value(65))
                .andExpect(jsonPath("$.supervisionRate").value(120))
                .andExpect(jsonPath("$.studentsToSupervise").value(12))
                .andExpect(jsonPath("$.semesterHours").value(294));

        // A value typed for the teacher wins over the grade's.
        mvc.perform(post("/api/pedagogie/teachers").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"person\": {\"firstName\": \"Leila\", \"lastName\": \"BOUSBIA\"},"
                                + " \"gradeCode\": \"MT\", \"employmentType\": \"PERMANENT\", \"studentsToSupervise\": 8}"))
                .andExpect(jsonPath("$.studentsToSupervise").value(8))
                .andExpect(jsonPath("$.semesterHours").value(294));

        mvc.perform(put("/api/pedagogie/teacher-grades/" + gradeId).with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\": \"MT\", \"label\": {\"fr\": \"Maître technologue\"}, \"hourlyRate\": 60}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hourlyRate").value(60));
        mvc.perform(delete("/api/archive/TeacherGrade/" + gradeId).with(as("superadmin")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("teacherGrade.used"));

        String unused = read(body(mvc.perform(post("/api/pedagogie/teacher-grades").with(as("superadmin"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"code\": \"VAC\", \"label\": {\"fr\": \"Vacataire\"}}"))),
                "$.id");
        mvc.perform(delete("/api/archive/TeacherGrade/" + unused).with(as("superadmin")))
                .andExpect(status().isNoContent());
    }
}
