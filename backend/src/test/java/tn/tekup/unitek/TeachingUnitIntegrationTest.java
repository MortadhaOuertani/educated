package tn.tekup.unitek;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import static org.assertj.core.api.Assertions.assertThat;

import com.jayway.jsonpath.JsonPath;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

class TeachingUnitIntegrationTest extends IntegrationTest {

    @Test
    void aUnitGetsItsSubjectsWithTheirRulesAndCanBeDeleted() throws Exception {
        String planId = read(body(mvc.perform(get("/api/pedagogie/study-plans").with(as("superadmin")))), "$[0].id");
        String subjectId = read(body(mvc.perform(get("/api/pedagogie/subjects").with(as("superadmin")))), "$[0].id");

        String plan = body(mvc.perform(post("/api/pedagogie/study-plans/" + planId + "/units").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\": \"UE-TEST\", \"name\": \"Sciences fondamentales\", \"coefficient\": 6}"))
                .andExpect(status().isCreated()));
        String unitId = only(plan, "$.units[?(@.code == 'UE-TEST')].id");

        String subject = "{\"subjectId\": \"" + subjectId + "\", \"coefficient\": 3, \"lectureHours\": 42,"
                + " \"eliminatoryMark\": 10, \"deferred\": true, \"deferredSemester\": 2, \"optional\": false,"
                + " \"reportOrder\": 2, \"reportLabel\": \"Algèbre\", \"internship\": true,"
                + " \"hiddenInReport\": true, \"maxStudents\": 30,"
                + " \"assessments\": [{\"assessmentType\": \"EXAM\", \"weightPercent\": 100}]}";
        plan = body(mvc.perform(post("/api/pedagogie/units/" + unitId + "/subjects").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(subject))
                .andExpect(status().isCreated()));
        String planSubjectId = only(plan, "$.units[?(@.code == 'UE-TEST')].subjects[0].id");
        List<Object> order = JsonPath.read(plan, "$.units[?(@.code == 'UE-TEST')].subjects[0].reportOrder");
        List<Object> hidden = JsonPath.read(plan, "$.units[?(@.code == 'UE-TEST')].subjects[0].hiddenInReport");
        org.assertj.core.api.Assertions.assertThat(order).containsExactly(2);
        org.assertj.core.api.Assertions.assertThat(hidden).containsExactly(true);
        mvc.perform(post("/api/pedagogie/units/" + unitId + "/subjects").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(subject))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("unit.subjectTaken"));

        // Not deferred any more: the période report stays, it does not depend on it.
        plan = body(mvc.perform(put("/api/pedagogie/unit-subjects/" + planSubjectId).with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(subject.replace("\"deferred\": true",
                                "\"deferred\": false")))
                .andExpect(status().isOk()));
        List<Object> deferredSemester = JsonPath.read(plan,
                "$.units[?(@.code == 'UE-TEST')].subjects[0].deferredSemester");
        org.assertj.core.api.Assertions.assertThat(deferredSemester).containsExactly(2);

        mvc.perform(put("/api/pedagogie/units/" + unitId).with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\": \"UE-TEST\", \"name\": \"Sciences\", \"credits\": 5}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.units[?(@.code == 'UE-TEST')].credits", hasItem(5)));

        mvc.perform(delete("/api/archive/TeachingUnit/" + unitId).with(as("superadmin")))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/pedagogie/study-plans/" + planId).with(as("superadmin")))
                .andExpect(jsonPath("$.units[*].id", not(hasItem(unitId))));
    }

    @Test
    void aUnitOfALevelWithoutPlanMakesThePlan() throws Exception {
        String levelId = read(body(mvc.perform(get("/api/parametrage/study-levels").with(as("superadmin")))), "$[0].id");
        String body = "{\"studyLevelId\": \"" + levelId + "\", \"semesterNumber\": 7,"
                + " \"unit\": {\"code\": \"UE-S7\", \"name\": \"Unité du septième semestre\"}}";
        String plan = body(mvc.perform(post("/api/pedagogie/units").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.semesterNumber").value(7))
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.units[*].code", hasItem("UE-S7"))));
        String planId = read(plan, "$.id");
        // A second unit goes in the same plan.
        mvc.perform(post("/api/pedagogie/units").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content(body.replace("UE-S7", "UE-S7B")))
                .andExpect(jsonPath("$.id").value(planId))
                .andExpect(jsonPath("$.units.length()").value(2));
    }

    @Test
    void eachYearHasItsOwnPlanCopiedFromTheYearBefore() throws Exception {
        String levelId = read(body(mvc.perform(get("/api/parametrage/study-levels").with(as("superadmin")))), "$[0].id");
        String current = only(body(mvc.perform(get("/api/parametrage/academic-years").with(as("superadmin")))),
                "$[?(@.current == true)].id");
        String other = read(body(mvc.perform(post("/api/parametrage/academic-years").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"code": "2020-2021", "startDate": "2020-09-01", "endDate": "2021-07-31",
                                 "periods": [{"code": "S1", "name": "Semestre 1", "startDate": "2020-09-01",
                                              "endDate": "2021-01-31"}]}"""))
                .andExpect(status().isCreated())), "$.id");
        String unit = "{\"studyLevelId\": \"" + levelId + "\", \"semesterNumber\": 9, \"academicYearId\": \"%s\","
                + " \"unit\": {\"code\": \"UE-S9\", \"name\": \"Unité du neuvième semestre\", \"coefficient\": 2}}";
        String first = body(mvc.perform(post("/api/pedagogie/units").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(unit.formatted(other)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.academicYearId").value(other)));
        String firstId = read(first, "$.id");

        // The plan of 2020-2021 is not a plan of the current year.
        mvc.perform(get("/api/pedagogie/study-plans").param("academicYearId", current).param("semesterNumber", "9")
                        .with(as("superadmin")))
                .andExpect(jsonPath("$.length()").value(0));

        // Copied into the current year: a new plan with the same units; copying again keeps it.
        String copy = "{\"fromYearId\": \"" + other + "\", \"toYearId\": \"" + current + "\"}";
        mvc.perform(post("/api/pedagogie/study-plans/copy").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(copy))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.copied").value(1));
        String copied = body(mvc.perform(get("/api/pedagogie/study-plans").param("academicYearId", current)
                .param("semesterNumber", "9").with(as("superadmin"))));
        assertThat(only(copied, "$[*].id")).isNotEqualTo(firstId);
        assertThat(only(copied, "$[0].units[*].code")).isEqualTo("UE-S9");
        mvc.perform(post("/api/pedagogie/study-plans/copy").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(copy))
                .andExpect(jsonPath("$.copied").value(0))
                .andExpect(jsonPath("$.skipped").value(1));

        // Changing the current year's copy leaves 2020-2021 as it was.
        String copiedUnit = only(copied, "$[0].units[*].id");
        mvc.perform(put("/api/pedagogie/units/" + copiedUnit).with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\": \"UE-S9\", \"name\": \"Unité du neuvième semestre\", \"coefficient\": 5}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/pedagogie/study-plans/" + firstId).with(as("superadmin")))
                .andExpect(jsonPath("$.units[0].coefficient").value(2));
    }

    private static String only(String json, String path) {
        List<String> found = JsonPath.read(json, path);
        return found.getFirst();
    }
}
