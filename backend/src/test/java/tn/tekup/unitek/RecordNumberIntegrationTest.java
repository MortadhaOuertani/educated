package tn.tekup.unitek;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.assertj.core.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

class RecordNumberIntegrationTest extends IntegrationTest {

    @Test
    void recordsGetIncreasingNumbersThatStayWhenTheyChange() throws Exception {
        String first = body(mvc.perform(post("/api/parametrage/diplomas").with(as("superadmin"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"code\": \"NUM-1\", \"name\": \"Premier\"}"))
                .andExpect(status().isCreated()));
        String second = body(mvc.perform(post("/api/parametrage/diplomas").with(as("superadmin"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"code\": \"NUM-2\", \"name\": \"Second\"}"))
                .andExpect(status().isCreated()));
        Number n1 = read(first, "$.recordNumber");
        Number n2 = read(second, "$.recordNumber");
        Assertions.assertThat(n2.longValue()).isGreaterThan(n1.longValue());

        String id = read(first, "$.id");
        mvc.perform(put("/api/parametrage/diplomas/" + id).with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"code\": \"NUM-1\", \"name\": \"Renommé\"}"))
                .andExpect(jsonPath("$.recordNumber").value(n1.longValue()));
    }
}
