package tn.tekup.unitek;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

class SubjectIntegrationTest extends IntegrationTest {

    @Test
    void aSubjectKeepsItsReportLabelNatureAndHoursAndItsCodeStaysUnique() throws Exception {
        String id = read(body(mvc.perform(post("/api/pedagogie/subjects").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\": \"ALG-1\", \"name\": {\"fr\": \"Algèbre 1\", \"ar\": \"جبر 1\"},"
                                + " \"reportLabel\": \"Algèbre\", \"nature\": \"Fondamentale\", \"defaultHours\": 42,"
                                + " \"defaultCoefficient\": 3}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.reportLabel").value("Algèbre"))
                .andExpect(jsonPath("$.defaultHours").value(42))), "$.id");

        mvc.perform(put("/api/pedagogie/subjects/" + id).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\": \"ALG-1\", \"name\": {\"fr\": \"Algèbre I\"}, \"nature\": \"Transversale\","
                                + " \"active\": false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name.fr").value("Algèbre I"))
                .andExpect(jsonPath("$.nature").value("Transversale"))
                .andExpect(jsonPath("$.reportLabel").doesNotExist())
                .andExpect(jsonPath("$.active").value(false));

        java.util.List<String> others = read(body(mvc.perform(get("/api/pedagogie/subjects").with(as("superadmin")))),
                "$[?(@.code != 'ALG-1')].code");
        String other = others.getFirst();
        mvc.perform(put("/api/pedagogie/subjects/" + id).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\": \"" + other + "\", \"name\": {\"fr\": \"Doublon\"}}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("subject.code"));
    }
}
