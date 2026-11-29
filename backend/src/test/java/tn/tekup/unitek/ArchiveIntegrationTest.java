package tn.tekup.unitek;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

class ArchiveIntegrationTest extends IntegrationTest {

    @Test
    void aDeletedObjectLeavesTheListsAndTheRulesStillApply() throws Exception {
        String id = read(body(mvc.perform(post("/api/stages/companies").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"name\": \"Société à supprimer\"}"))
                .andExpect(status().isCreated())), "$.id");
        mvc.perform(get("/api/stages/companies").with(as("superadmin")))
                .andExpect(jsonPath("$[*].id", hasItem(id)));

        mvc.perform(delete("/api/archive/Company/" + id).with(as("superadmin")))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/stages/companies").with(as("superadmin")))
                .andExpect(jsonPath("$[*].id", not(hasItem(id))));
        mvc.perform(delete("/api/archive/Company/" + id).with(as("superadmin")))
                .andExpect(status().isNotFound());

        // Not deletable here, the current year, and people without the DELETE right.
        mvc.perform(delete("/api/archive/Payment/" + id).with(as("superadmin")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("archive.notAllowed"));
        String yearId = first(body(mvc.perform(get("/api/parametrage/academic-years").with(as("superadmin")))),
                "$[?(@.current == true)].id");
        mvc.perform(delete("/api/archive/AcademicYear/" + yearId)
                        .with(as("superadmin")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("academicYear.current"));
        mvc.perform(delete("/api/archive/Company/" + id).with(as("student.demo")))
                .andExpect(status().isForbidden());
    }

    @Test
    void aPublishedTimetableCannotBeDeleted() throws Exception {
        String timetableId = first(body(mvc.perform(get("/api/emploidutemps/timetables?schoolClassId=" + demoClassId())
                .with(as("superadmin")))), "$[?(@.status == 'PUBLISHED')].id");
        mvc.perform(delete("/api/archive/Timetable/" + timetableId)
                        .with(as("superadmin")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("timetable.notDeletable"));
    }

    /** The first match of a filter path ("$[?(@.current == true)].id"). */
    private static String first(String json, String path) {
        java.util.List<String> found = com.jayway.jsonpath.JsonPath.read(json, path);
        return found.getFirst();
    }
}
