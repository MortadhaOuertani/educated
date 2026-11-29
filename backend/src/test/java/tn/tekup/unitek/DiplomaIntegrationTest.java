package tn.tekup.unitek;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

class DiplomaIntegrationTest extends IntegrationTest {

    @Test
    void aFiliereShowsItsDiplomaAndFollowsItsRenaming() throws Exception {
        String diplomaId = read(body(mvc.perform(post("/api/parametrage/diplomas").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"code\": \"LIC\", \"name\": \"Licence\"}"))
                .andExpect(status().isCreated())), "$.id");
        mvc.perform(post("/api/parametrage/diplomas").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"code\": \"lic\", \"name\": \"Autre\"}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("diploma.codeTaken"));

        String programId = read(body(mvc.perform(post("/api/parametrage/programs").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\": \"GC\", \"name\": \"Génie civil\", \"diplomaId\": \"" + diplomaId + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.diplomaTitle").value("Licence"))), "$.id");

        mvc.perform(put("/api/parametrage/diplomas/" + diplomaId).with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\": \"LIC\", \"name\": \"Licence appliquée\"}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/parametrage/programs").with(as("superadmin")))
                .andExpect(jsonPath("$[?(@.id == '" + programId + "')].diplomaTitle").value("Licence appliquée"));

        String specId = read(body(mvc.perform(post("/api/parametrage/specializations").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\": \"STR\", \"name\": \"Structures\", \"programId\": \"" + programId + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.active").value(true))), "$.id");
        mvc.perform(put("/api/parametrage/specializations/" + specId).with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"code\": \"STR\", \"name\": \"Structures\", "
                                + "\"programId\": \"" + programId + "\", \"active\": false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));
    }
}
