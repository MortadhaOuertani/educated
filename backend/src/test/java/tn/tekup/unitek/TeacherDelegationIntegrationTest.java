package tn.tekup.unitek;

import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

/**
 * The Super Admin builds a role and gives it to a teacher: the teacher can then do exactly what the role allows in
 * the back office (here, give a class's subject to another teacher), and nothing more.
 */
class TeacherDelegationIntegrationTest extends IntegrationTest {

    @Test
    void teacherGivenACoordinatorRoleCanReassignClassesAndNothingElse() throws Exception {
        signIn("superadmin");
        String teacherUserId = signIn("teacher.demo");
        String classId = demoClassId();

        // Without a back-office role, the teacher cannot see or change teaching assignments.
        mvc.perform(get("/api/pedagogie/assignments?schoolClassId=" + classId).with(as("teacher.demo")))
                .andExpect(status().isForbidden());

        // The Super Admin creates the role "Coordinateur pédagogique": deny everything except reading teachers and
        // classes, and reading and changing teaching assignments.
        String role = body(mvc.perform(post("/api/administration/roles").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"name": "Coordinateur pédagogique", "description": "Répartit les cours",
                                 "permissionPolicy": "DENY_ALL_BY_DEFAULT"}
                                """))
                .andExpect(status().isCreated()));
        String roleId = read(role, "$.id");
        mvc.perform(put("/api/administration/roles/" + roleId + "/layers").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"description": "Répartit les cours", "visibleModules": ["PEDAGOGIE"],
                                 "typePermissions": [
                                   {"targetType": "TeachingAssignment", "read": "ALLOW", "write": "ALLOW",
                                    "create": "INHERIT", "delete": "INHERIT", "navigate": "INHERIT"},
                                   {"targetType": "Teacher", "read": "ALLOW", "write": "INHERIT",
                                    "create": "INHERIT", "delete": "INHERIT", "navigate": "INHERIT"}],
                                 "navigationPermissions": [], "deniedActions": []}
                                """))
                .andExpect(status().isOk());

        // The Super Admin gives the role to the teacher.
        mvc.perform(post("/api/administration/users/" + teacherUserId + "/roles").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"roleId\":\"" + roleId + "\"}"))
                .andExpect(status().isOk());

        // The teacher now has the rights of the role, on top of the teacher portal.
        mvc.perform(get("/api/me").with(as("teacher.demo")))
                .andExpect(jsonPath("$.personType").value("TEACHER"))
                .andExpect(jsonPath("$.visibleModules", hasItem("PEDAGOGIE")))
                .andExpect(jsonPath("$.permissions.TeachingAssignment", hasItem("WRITE")));
        mvc.perform(get("/api/teacher/sessions?from=2026-11-16&to=2026-11-22").with(as("teacher.demo")))
                .andExpect(status().isOk());

        // ...so they can give one of the class's subjects to another teacher.
        String assignments = body(mvc.perform(get("/api/pedagogie/assignments?schoolClassId=" + classId)
                        .with(as("teacher.demo")))
                .andExpect(status().isOk()));
        String assignmentId = read(assignments, "$[0].id");
        String other = body(mvc.perform(post("/api/pedagogie/teachers").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"person": {"firstName": "Amel", "lastName": "Gharbi"}, "employeeNumber": "T-901",
                                 "gradeCode": "MA", "employmentType": "PERMANENT", "statutoryHours": 10}
                                """))
                .andExpect(status().isCreated()));
        String otherTeacherId = read(other, "$.id");
        mvc.perform(put("/api/pedagogie/assignments/" + assignmentId + "/teacher").with(as("teacher.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"teacherId\":\"" + otherTeacherId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.teacherName").value("GHARBI Amel"));

        // The role does not allow anything else: no new teachers, no student records, no roles.
        mvc.perform(post("/api/pedagogie/teachers").with(as("teacher.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"person": {"firstName": "X", "lastName": "Y"}, "employeeNumber": "T-902",
                                 "gradeCode": "MA", "employmentType": "PERMANENT", "statutoryHours": 10}
                                """))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/scolarite/students").with(as("teacher.demo")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/administration/roles").with(as("teacher.demo")))
                .andExpect(status().isForbidden());
    }
}
