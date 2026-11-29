package tn.tekup.unitek;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.time.LocalDate;
import java.util.List;
import org.assertj.core.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

class AssignmentTeacherIntegrationTest extends IntegrationTest {

    @Test
    void theTeacherChangeOfAnAssignmentForAllSessionsReachesItsScheduledSessions() throws Exception {
        LocalDate from = LocalDate.now();
        String sessionsUrl = "/api/emploidutemps/sessions?schoolClassId=" + demoClassId() + "&from=" + from + "&to="
                + from.plusDays(60);
        String sessions = body(mvc.perform(get(sessionsUrl).with(as("superadmin"))));
        List<String> scheduled = JsonPath.read(sessions, "$[?(@.status == 'SCHEDULED')].teachingAssignmentId");
        Assertions.assertThat(scheduled).isNotEmpty();
        String assignmentId = scheduled.getFirst();
        String assignment = body(mvc.perform(get("/api/pedagogie/assignments?schoolClassId=" + demoClassId())
                .with(as("superadmin"))));
        String oldTeacher = JsonPath.<List<String>>read(assignment, "$[?(@.id == '" + assignmentId + "')].teacherId")
                .getFirst();

        mvc.perform(put("/api/pedagogie/assignments/" + assignmentId + "/teacher").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"teacherId\": null, \"startDate\": \"" + from
                                + "\", \"groupCode\": \"G1\", \"allSessions\": true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.teacherId").doesNotExist())
                .andExpect(jsonPath("$.groupCode").value("G1"))
                .andExpect(jsonPath("$.teacherFrom").value(from.toString()));
        List<String> moved = JsonPath.read(body(mvc.perform(get(sessionsUrl).with(as("superadmin")))),
                "$[?(@.status == 'SCHEDULED' && @.teachingAssignmentId == '" + assignmentId + "')].teacherId");
        // The teacher is taken off: the scheduled sessions have none any more.
        Assertions.assertThat(moved).isNotEmpty().containsOnlyNulls();

        // An end before the start is refused; then everything goes back as it was for the other tests.
        mvc.perform(put("/api/pedagogie/assignments/" + assignmentId + "/teacher").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"teacherId\": \"" + oldTeacher + "\", \"startDate\": \"2027-01-10\","
                                + " \"endDate\": \"2027-01-01\"}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("assignment.dates"));
        mvc.perform(put("/api/pedagogie/assignments/" + assignmentId + "/teacher").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"teacherId\": \"" + oldTeacher + "\", \"allSessions\": true}"))
                .andExpect(status().isOk());
    }
}
