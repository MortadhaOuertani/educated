package tn.tekup.unitek;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

class TimetableSpreadIntegrationTest extends IntegrationTest {

    @Test
    void twoFortnightlySessionsShareATimeAndTheDraftIsSpreadOverTheWeeks() throws Exception {
        // A class of its own (with two subjects), so the other tests' version numbers stay as they expect.
        String levelId = demoStudyLevelId();
        String classId = read(body(mvc.perform(post("/api/parametrage/school-classes").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"code\": \"SPREAD-A\", \"studyLevelId\": \""
                                + levelId + "\", \"academicYearId\": \"" + currentYearId() + "\"}"))
                .andExpect(status().isCreated())), "$.id");
        String planSubjectId = read(body(mvc.perform(get("/api/pedagogie/assignments?schoolClassId=" + demoClassId())
                .with(as("superadmin")))), "$[0].studyPlanSubjectId");
        List<String> assignments = new java.util.ArrayList<>();
        for (String type : List.of("LECTURE", "TUTORIAL")) {
            assignments.add(read(body(mvc.perform(post("/api/pedagogie/assignments").with(as("superadmin"))
                    .contentType(MediaType.APPLICATION_JSON).content("{\"studyPlanSubjectId\": \"" + planSubjectId
                            + "\", \"schoolClassId\": \"" + classId + "\", \"sessionType\": \"" + type + "\"}"))
                    .andExpect(status().isCreated())), "$.id"));
        }
        String periodId = ((List<String>) read(body(mvc.perform(get("/api/parametrage/academic-years").with(as("superadmin")))),
                "$[?(@.current == true)].periods[0].id")).getFirst();
        String timetableId = read(body(mvc.perform(post("/api/emploidutemps/timetables").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"schoolClassId\": \"" + classId + "\", \"academicPeriodId\": \"" + periodId + "\"}"))
                .andExpect(status().isCreated())), "$.id");
        String url = "/api/emploidutemps/timetables/" + timetableId;
        String slot = "{\"teachingAssignmentId\": \"%s\", \"dayOfWeek\": \"SATURDAY\", \"startTime\": \"14:00\","
                + " \"endTime\": \"15:30\", \"shareWeeks\": %s}";

        String first = read(body(mvc.perform(post(url + "/slots").with(as("superadmin"))
                .contentType(MediaType.APPLICATION_JSON).content(slot.formatted(assignments.get(0), false)))
                .andExpect(status().isCreated())), "$.id");
        mvc.perform(post(url + "/slots").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content(slot.formatted(assignments.get(1), false)))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("slot.conflict"));
        String second = read(body(mvc.perform(post(url + "/slots").with(as("superadmin"))
                .contentType(MediaType.APPLICATION_JSON).content(slot.formatted(assignments.get(1), true)))
                .andExpect(status().isCreated())), "$.id");

        mvc.perform(put(url + "/slot-weeks").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"weeks\": {\"" + first + "\": [1, 2, 3], \"" + second + "\": [3, 4]}}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("slot.weeksOverlap"));
        String spread = body(mvc.perform(put(url + "/slot-weeks").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"weeks\": {\"" + first + "\": [1, 3, 5, 7], \"" + second + "\": [2, 4, 6]}}"))
                .andExpect(status().isOk()));
        List<List<Integer>> weeks = JsonPath.read(spread, "$.slots[?(@.id == '" + second + "')].weeks");
        org.assertj.core.api.Assertions.assertThat(weeks.getFirst()).containsExactly(2, 4, 6);
    }
}
