package tn.tekup.unitek;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import org.assertj.core.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

/** Lists are paged, sorted, filtered and searched by the server. */
class ListQueryIntegrationTest extends IntegrationTest {

    @Test
    void listsArePagedSortedFilteredAndSearched() throws Exception {
        for (String code : List.of("PG-A", "PG-B", "PG-C")) {
            mvc.perform(post("/api/parametrage/diplomas").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"code\": \"" + code + "\", \"name\": \"Pagination " + code + "\"}"))
                    .andExpect(status().isCreated());
        }

        // A page of two, newest first, among the three found by the search.
        String page = body(mvc.perform(get("/api/parametrage/diplomas?page=0&size=2&sort=code,desc&q=paginat pg-")
                .with(as("superadmin"))).andExpect(status().isOk()));
        Assertions.assertThat((Integer) read(page, "$.totalElements")).isEqualTo(3);
        Assertions.assertThat((Integer) read(page, "$.totalPages")).isEqualTo(2);
        Assertions.assertThat((List<String>) read(page, "$.content[*].code")).containsExactly("PG-C", "PG-B");

        // A filter on one field; an unknown parameter is ignored.
        mvc.perform(get("/api/parametrage/diplomas?page=0&code=pg-b&unknown=x").with(as("superadmin")))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].code").value("PG-B"));

        // Without page: the whole list, as before.
        String all = body(mvc.perform(get("/api/parametrage/diplomas?q=pagination").with(as("superadmin"))));
        Assertions.assertThat((List<String>) read(all, "$[*].code")).containsExactly("PG-A", "PG-B", "PG-C");

        // A filter on a linked record, and a value of the wrong type matches nothing.
        String yearId = currentYearId();
        mvc.perform(get("/api/parametrage/school-classes?page=0&academicYearId=" + yearId).with(as("superadmin")))
                .andExpect(jsonPath("$.totalElements").isNumber());
        mvc.perform(get("/api/parametrage/school-classes?page=0&academicYearId=not-an-id").with(as("superadmin")))
                .andExpect(jsonPath("$.totalElements").value(0));
    }
}
