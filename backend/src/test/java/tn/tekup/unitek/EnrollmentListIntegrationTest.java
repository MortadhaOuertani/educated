package tn.tekup.unitek;

import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.util.List;
import org.junit.jupiter.api.Test;
import tn.tekup.unitek.support.IntegrationTest;

class EnrollmentListIntegrationTest extends IntegrationTest {

    @Test
    void theEnrollmentsOfAYearComeWithTheirStudentAndClass() throws Exception {
        List<String> current = JsonPath.read(body(mvc.perform(get("/api/parametrage/academic-years")
                .with(as("superadmin")))), "$[?(@.current == true)].id");
        mvc.perform(get("/api/scolarite/enrollments?academicYearId=" + current.getFirst()).with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(org.hamcrest.Matchers.greaterThan(0)))
                .andExpect(jsonPath("$[*].matricule", everyItem(notNullValue())))
                .andExpect(jsonPath("$[*].schoolClassId", everyItem(notNullValue())));
        mvc.perform(get("/api/scolarite/enrollments?academicYearId=" + current.getFirst()).with(as("student.demo")))
                .andExpect(status().isForbidden());
    }
}
