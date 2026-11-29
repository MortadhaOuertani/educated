package tn.tekup.unitek;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

class SessionKindIntegrationTest extends IntegrationTest {

    private static final String PATH = "/api/emploidutemps/session-kinds";

    @Test
    void aSessionTypeHasANameAColourAndACategory() throws Exception {
        String id = read(body(mvc.perform(post(PATH).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\": \"Cours intégré\", \"color\": \"#B5179E\", \"category\": \"LECTURE\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.color").value("#b5179e"))), "$.id");
        mvc.perform(post(PATH).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\": \"X\", \"color\": \"violet\", \"category\": \"LECTURE\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(put(PATH + "/" + id).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\": \"Cours intégré\", \"color\": \"#b5179e\", \"category\": \"LAB\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.category").value("LAB"));
        mvc.perform(delete("/api/archive/SessionKind/" + id).with(as("superadmin")))
                .andExpect(status().isNoContent());
        mvc.perform(get(PATH).with(as("superadmin"))).andExpect(jsonPath("$[*].id", not(hasItem(id))));
    }
}
