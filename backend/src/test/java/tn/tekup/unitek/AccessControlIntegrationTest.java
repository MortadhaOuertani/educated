package tn.tekup.unitek;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

class AccessControlIntegrationTest extends IntegrationTest {

    @Test
    void superAdminIsSetUpOnFirstSignInAndSeesEverything() throws Exception {
        mvc.perform(get("/api/me").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.administrative").value(true))
                .andExpect(jsonPath("$.establishmentId").isNotEmpty());

        mvc.perform(get("/api/parametrage/academic-years").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].code").value("2026-2027"))
                .andExpect(jsonPath("$[0].current").value(true))
                .andExpect(jsonPath("$[0].periods.length()").value(2));

        mvc.perform(get("/api/parametrage/establishments").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].code").value("TEKUP"));
    }

    @Test
    void userWithoutRoleCanSignInButSeesNoData() throws Exception {
        mvc.perform(get("/api/me").with(as("nobody")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.administrative").value(false))
                .andExpect(jsonPath("$.establishmentId").doesNotExist());

        mvc.perform(get("/api/parametrage/academic-years").with(as("nobody")))
                .andExpect(status().isForbidden());
    }

    @Test
    void requestsWithoutTokenAreRejected() throws Exception {
        mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());
    }

    @Test
    void scolariteAgentOnlyGetsTheRoleGrants() throws Exception {
        String agentId = signIn("agent.scolarite");
        signIn("superadmin");
        String scolariteRoleId = roleId("Scolarité");

        mvc.perform(post("/api/administration/users/" + agentId + "/roles").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"roleId\":\"" + scolariteRoleId + "\"}"))
                .andExpect(status().isOk());

        mvc.perform(get("/api/parametrage/academic-years").with(as("agent.scolarite")))
                .andExpect(status().isOk());
        mvc.perform(post("/api/parametrage/academic-years").with(as("agent.scolarite"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"2027-2028\",\"startDate\":\"2027-09-01\",\"endDate\":\"2028-07-31\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/administration/roles").with(as("agent.scolarite")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/me").with(as("agent.scolarite")))
                .andExpect(jsonPath("$.visibleModules", hasItem("SCOLARITE")))
                .andExpect(jsonPath("$.visibleModules", not(hasItem("FINANCES"))))
                .andExpect(jsonPath("$.permissions.Student", hasItem("READ")))
                .andExpect(jsonPath("$.permissions.Student", not(hasItem("DELETE"))));
    }

    @Test
    void nobodyCanChangeTheirOwnAccess() throws Exception {
        String superAdminId = signIn("superadmin");
        mvc.perform(post("/api/administration/users/" + superAdminId + "/roles").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"roleId\":\"" + roleId("Enseignant") + "\"}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("user.selfChange"));
    }

    @Test
    void aSuperAdminGivesAnAdminRoleWithoutASecondApproval() throws Exception {
        String candidateId = signIn("candidate.admin");
        signIn("superadmin");

        mvc.perform(post("/api/administration/users/" + candidateId + "/roles")
                        .with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"roleId\":\"" + roleId("Super Admin") + "\"}"))
                .andExpect(status().isOk());

        mvc.perform(get("/api/me").with(as("candidate.admin")))
                .andExpect(jsonPath("$.administrative").value(true));
        mvc.perform(get("/api/administration/role-change-requests").with(as("superadmin")))
                .andExpect(jsonPath("$.length()").value(0));
    }

    private String roleId(String name) throws Exception {
        String roles = body(mvc.perform(get("/api/administration/roles").with(as("superadmin"))));
        List<String> ids = read(roles, "$[?(@.name == '" + name + "')].id");
        return ids.getFirst();
    }

    @Test
    void aSuperAdminCreatesAUserWithItsKeycloakSignInAndARole() throws Exception {
        java.util.UUID keycloakId = java.util.UUID.randomUUID();
        org.mockito.Mockito.when(keycloakAccounts.create(
                        org.mockito.ArgumentMatchers.eq("nouvel.agent"), org.mockito.ArgumentMatchers.anyString(),
                        org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.anyString(),
                        org.mockito.ArgumentMatchers.anyString()))
                .thenReturn(keycloakId);
        signIn("superadmin");
        String scolariteRoleId = roleId("Scolarité");
        String request = """
                {"username":"nouvel.agent","email":"nouvel.agent@tekup.local","firstName":"Nadia","lastName":"Agent",
                 "personType":"STAFF","roleId":"%s"}""".formatted(scolariteRoleId);

        mvc.perform(post("/api/administration/users").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.username").value("nouvel.agent"))
                .andExpect(jsonPath("$.temporaryPassword").isString())
                .andExpect(jsonPath("$.pendingRole").doesNotExist());

        // The person signs in with the Keycloak account just created: same account, with its role.
        String userId = read(body(mvc.perform(get("/api/me").with(jwt().jwt(token -> token
                .subject(keycloakId.toString()).claim("preferred_username", "nouvel.agent"))))), "$.userId");
        mvc.perform(get("/api/administration/users/" + userId).with(as("superadmin")))
                .andExpect(jsonPath("$.roles[0].name").value("Scolarité"));

        mvc.perform(post("/api/administration/users").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isUnprocessableContent());
    }

    @Test
    void anAgentWithoutTheRightCannotCreateUsers() throws Exception {
        mvc.perform(post("/api/administration/users").with(as("nobody"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"x\",\"email\":\"x@x.tn\",\"firstName\":\"X\",\"lastName\":\"Y\",\"personType\":\"STAFF\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void aRoleCanBeSavedAgainWithTheModulesAndRightsItAlreadyHas() throws Exception {
        signIn("superadmin");
        String roleId = read(body(mvc.perform(post("/api/administration/roles").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\": \"Caisse\", \"permissionPolicy\": \"DENY_ALL_BY_DEFAULT\"}"))
                .andExpect(status().isCreated())), "$.id");
        String layers = """
                {"description": "Encaissements", "visibleModules": ["FINANCES"%s],
                 "typePermissions": [
                   {"targetType": "Installment", "read": "ALLOW", "write": "INHERIT", "create": "INHERIT",
                    "delete": "INHERIT", "navigate": "ALLOW"}%s],
                 "navigationPermissions": [], "deniedActions": ["Payer"]}""";
        String first = layers.formatted("", "");
        String path = "/api/administration/roles/" + roleId + "/layers";
        mvc.perform(put(path).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON).content(first))
                .andExpect(status().isOk());
        // Saved again unchanged: the rows already there are kept, not added a second time.
        mvc.perform(put(path).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON).content(first))
                .andExpect(status().isOk());
        // Then with one more module and right: added next to the kept ones.
        String second = layers.formatted(", \"COMMUNICATION\"", """
                , {"targetType": "Payment", "read": "ALLOW", "write": "ALLOW", "create": "ALLOW",
                   "delete": "INHERIT", "navigate": "ALLOW"}""");
        mvc.perform(put(path).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON).content(second))
                .andExpect(status().isOk());
        mvc.perform(get("/api/administration/roles/" + roleId).with(as("superadmin")))
                .andExpect(jsonPath("$.visibleModules.length()").value(2))
                .andExpect(jsonPath("$.typePermissions.length()").value(2));
    }

    @Test
    void eachSectionHasItsOwnRightsAndARoleCanHideIt() throws Exception {
        String agentId = signIn("agent.stages");
        signIn("superadmin");
        String roleId = read(body(mvc.perform(post("/api/administration/roles").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\": \"Sessions de stage\", \"permissionPolicy\": \"DENY_ALL_BY_DEFAULT\"}"))
                .andExpect(status().isCreated())), "$.id");
        String layers = """
                {"description": "", "visibleModules": ["STAGES"],
                 "typePermissions": [
                   {"targetType": "InternshipCampaign", "read": "ALLOW", "write": "ALLOW", "create": "INHERIT",
                    "delete": "INHERIT", "navigate": "ALLOW"},
                   {"targetType": "DefenseMention", "read": "ALLOW", "write": "INHERIT", "create": "INHERIT",
                    "delete": "INHERIT", "navigate": "ALLOW"}],
                 "navigationPermissions": [{"itemPath": "/mentions", "navigate": "DENY"}], "deniedActions": []}""";
        mvc.perform(put("/api/administration/roles/" + roleId + "/layers").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(layers))
                .andExpect(status().isOk());
        mvc.perform(post("/api/administration/users/" + agentId + "/roles").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"roleId\":\"" + roleId + "\"}"))
                .andExpect(status().isOk());

        // The request sessions and the mentions are readable without the right on the requests or the defenses.
        mvc.perform(get("/api/stages/campaigns").with(as("agent.stages"))).andExpect(status().isOk());
        mvc.perform(get("/api/stages/mentions").with(as("agent.stages"))).andExpect(status().isOk());
        mvc.perform(get("/api/stages/natures").with(as("agent.stages"))).andExpect(status().isOk());
        mvc.perform(get("/api/stages/internships").with(as("agent.stages"))).andExpect(status().isForbidden());
        // Reading the mentions does not let the role add one, nor touch the tranches of Finances.
        mvc.perform(post("/api/stages/mentions").with(as("agent.stages")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"label\": \"Passable\", \"minGrade\": 10}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/finances/payment-periods").with(as("agent.stages"))).andExpect(status().isForbidden());

        mvc.perform(get("/api/me").with(as("agent.stages")))
                .andExpect(jsonPath("$.permissions.InternshipCampaign", hasItem("WRITE")))
                .andExpect(jsonPath("$.permissions.DefenseMention", hasItem("READ")))
                .andExpect(jsonPath("$.permissions.DefenseMention", not(hasItem("CREATE"))))
                .andExpect(jsonPath("$.hiddenSections", hasItem("/mentions")));
        mvc.perform(get("/api/me").with(as("superadmin"))).andExpect(jsonPath("$.hiddenSections.length()").value(0));

        // With a second role that does not hide it, the section comes back.
        String scolariteRoleId = roleId("Scolarité");
        mvc.perform(post("/api/administration/users/" + agentId + "/roles").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"roleId\":\"" + scolariteRoleId + "\"}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/me").with(as("agent.stages"))).andExpect(jsonPath("$.hiddenSections.length()").value(0));
    }
}
