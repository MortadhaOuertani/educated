package tn.tekup.unitek;

import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.util.List;
import org.junit.jupiter.api.Test;
import tn.tekup.unitek.support.IntegrationTest;

class TimetableListIntegrationTest extends IntegrationTest {

    @Test
    void theTimetablesOfAPeriodComeWithTheDaysTheyHaveSessionsOn() throws Exception {
        String ofClass = body(mvc.perform(get("/api/emploidutemps/timetables?schoolClassId=" + demoClassId())
                .with(as("superadmin"))));
        List<String> published = JsonPath.read(ofClass, "$[?(@.status == 'PUBLISHED')].id");
        List<String> periods = JsonPath.read(ofClass, "$[?(@.status == 'PUBLISHED')].academicPeriodId");
        List<List<String>> dates = JsonPath.read(ofClass, "$[?(@.status == 'PUBLISHED')].sessionDates");
        org.assertj.core.api.Assertions.assertThat(dates.getFirst()).isNotEmpty();

        mvc.perform(get("/api/emploidutemps/timetables?academicPeriodId=" + periods.getFirst()).with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].id", hasItem(published.getFirst())));
        mvc.perform(get("/api/emploidutemps/timetables").with(as("superadmin")))
                .andExpect(status().isUnprocessableContent());
    }
}
