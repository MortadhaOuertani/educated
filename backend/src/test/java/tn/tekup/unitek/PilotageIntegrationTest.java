package tn.tekup.unitek;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

/** The university calendar, the slot control and the absence overview, through the API. */
class PilotageIntegrationTest extends IntegrationTest {

    @Test
    void theCalendarKeepsTheDaysWithoutClasses() throws Exception {
        String created = body(mvc.perform(post("/api/emploidutemps/calendar-closures").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"label": "Vacances d'hiver", "closureType": "VACATION",
                                 "startDate": "2026-12-21", "endDate": "2027-01-03"}"""))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.closureType").value("VACATION")));
        mvc.perform(post("/api/emploidutemps/calendar-closures").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"label": "À l'envers", "closureType": "OTHER",
                                 "startDate": "2027-01-03", "endDate": "2026-12-21"}"""))
                .andExpect(status().isUnprocessableContent());
        mvc.perform(get("/api/emploidutemps/calendar-closures").with(as("student.demo")))
                .andExpect(status().isForbidden());

        mvc.perform(delete("/api/emploidutemps/calendar-closures/" + read(created, "$.id")).with(as("superadmin")))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/emploidutemps/calendar-closures").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.label == \"Vacances d'hiver\")]").isEmpty());
    }

    @Test
    void theSlotControlAndTheAbsenceOverviewAnswerForAPeriod() throws Exception {
        mvc.perform(get("/api/emploidutemps/slot-control?from=2026-11-16&to=2026-11-22").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scheduled").isNumber())
                .andExpect(jsonPath("$.conflicts").isArray())
                .andExpect(jsonPath("$.withoutRoom").isArray());
        mvc.perform(get("/api/emploidutemps/slot-control?from=2026-01-01&to=2027-12-31").with(as("superadmin")))
                .andExpect(status().isUnprocessableContent());

        mvc.perform(get("/api/assiduite/absence-pilot?from=2026-09-01&to=2026-11-22").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.atRiskPercent").isNumber())
                .andExpect(jsonPath("$.overall.label").value("Toutes les classes"))
                .andExpect(jsonPath("$.byClass").isArray());
        mvc.perform(get("/api/assiduite/attention").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.callsNotDone").isNumber())
                .andExpect(jsonPath("$.hoursToValidate").isNumber());
        mvc.perform(get("/api/assiduite/attention").with(as("student.demo"))).andExpect(status().isForbidden());
    }

    @Test
    void eachSubjectHasItsHourVolume() throws Exception {
        mvc.perform(get("/api/emploidutemps/hour-volumes?schoolClassId=" + demoClassId()).with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].subjectName").isString())
                .andExpect(jsonPath("$[0].scheduledHours").isNumber())
                .andExpect(jsonPath("$[0].doneHours").isNumber());
        mvc.perform(get("/api/emploidutemps/hour-volumes").with(as("superadmin")))
                .andExpect(status().isUnprocessableContent());

        String plans = body(mvc.perform(get("/api/pedagogie/study-plans").with(as("superadmin"))));
        String planId = read(plans, "$[0].id");
        String planSubjectId = read(plans, "$[0].units[0].subjects[0].id");
        String hours = "/api/pedagogie/study-plans/" + planId + "/subjects/" + planSubjectId + "/hours";
        mvc.perform(put(hours).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"lectureHours\": 21, \"tutorialHours\": 10, \"labHours\": 12}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.units[0].subjects[0].tutorialHours").value(10))
                .andExpect(jsonPath("$.units[0].subjects[0].labHours").value(12));
        mvc.perform(put(hours).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"lectureHours\": -3}"))
                .andExpect(status().isBadRequest());
    }
}
