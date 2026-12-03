package tn.tekup.unitek;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

/**
 * Préinscription en ligne: the public form, the staff's review (refuse with a reason, accept with a payment mode),
 * the fee plan split by the mode, the enrollment validation, blocking a student's access, payment modes.
 */
class PreRegistrationIntegrationTest extends IntegrationTest {

    private static final AtomicInteger SEQ = new AtomicInteger(10_000_000);

    private String application(String levelId, String email, String cin) {
        return """
                {"firstName": "Sana", "lastName": "Trabelsi", "gender": "FEMALE", "birthDate": "2005-03-12",
                 "birthPlace": "Sfax", "maritalStatus": "SINGLE", "nationality": "Tunisienne",
                 "mobile": "+216 20123456", "email": "%s", "idDocumentType": "CIN", "idDocumentNumber": "%s",
                 "country": "Tunisie", "governorate": "Sfax", "city": "Sfax Ville", "addressLine": "Rue 1",
                 "baccalaureateCountry": "Tunisie", "baccalaureateYear": 2024,
                 "baccalaureateSection": "Mathématiques", "studyLevelId": "%s", "studyRhythm": "DAY",
                 "consent": true}
                """.formatted(email, cin, levelId);
    }

    private String submit(String levelId) throws Exception {
        int n = SEQ.incrementAndGet();
        String json = body(mvc.perform(post("/api/public/registration").contentType(MediaType.APPLICATION_JSON)
                        .with(request -> {
                            request.setRemoteAddr("10.0." + (n % 250) + "." + (n / 250 % 250));
                            return request;
                        })
                        .content(application(levelId, "cand" + n + "@test.local", String.valueOf(n))))
                .andExpect(status().isCreated()));
        Number file = read(json, "$.fileNumber");
        String list = body(mvc.perform(get("/api/scolarite/pre-registrations?recordNumber=" + file)
                .with(as("superadmin"))).andExpect(status().isOk()));
        return read(list, "$[0].id");
    }

    private String changeStatus(List<String> ids, String status, String note, String modeId) throws Exception {
        String idsJson = ids.stream().map(id -> "\"" + id + "\"").reduce((a, b) -> a + "," + b).orElse("");
        return body(mvc.perform(post("/api/scolarite/pre-registrations/status").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"ids": [%s], "status": "%s", "note": %s, "paymentModeId": %s}
                                """.formatted(idsJson, status, note == null ? "null" : "\"" + note + "\"",
                                modeId == null ? "null" : "\"" + modeId + "\"")))
                .andExpect(status().isOk()));
    }

    private String modeId(String code) throws Exception {
        List<String> ids = read(body(mvc.perform(get("/api/finances/payment-modes").with(as("superadmin")))),
                "$[?(@.code == '" + code + "')].id");
        return ids.getFirst();
    }

    @Test
    void publicFormListsLevelsAndRefusesBadInput() throws Exception {
        signIn("superadmin");
        mvc.perform(get("/api/public/registration/form"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.open").value(true))
                .andExpect(jsonPath("$.academicYear").isNotEmpty())
                .andExpect(jsonPath("$.levels.length()").value(org.hamcrest.Matchers.greaterThan(0)));
        mvc.perform(get("/api/public/registration/NOPE/form")).andExpect(status().isNotFound());

        String levelId = demoStudyLevelId();
        mvc.perform(post("/api/public/registration").contentType(MediaType.APPLICATION_JSON)
                        .content(application(levelId, "x@test.local", "12345678").replace("\"consent\": true",
                                "\"consent\": false")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("preRegistration.consent"));
        mvc.perform(post("/api/public/registration").contentType(MediaType.APPLICATION_JSON)
                        .content(application(levelId, "not-an-email", "12345678")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("preRegistration.field.email"));
        mvc.perform(post("/api/public/registration").contentType(MediaType.APPLICATION_JSON)
                        .content(application(levelId, "y@test.local", "12AB")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("preRegistration.field.idDocumentNumber"));

        // Same email twice in the same year: refused.
        mvc.perform(post("/api/public/registration").contentType(MediaType.APPLICATION_JSON)
                        .content(application(levelId, "twice@test.local", "55555555")))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/public/registration").contentType(MediaType.APPLICATION_JSON)
                        .content(application(levelId, "TWICE@test.local", "55555556")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("preRegistration.duplicateEmail"));

        // The staff is notified of each new request.
        mvc.perform(get("/api/me/notifications").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.title == 'Nouvelle préinscription')]").isNotEmpty());
    }

    @Test
    void refuseNeedsAReasonAndAcceptMakesAStudentWithFeesByMode() throws Exception {
        String levelId = demoStudyLevelId();
        String yearId = currentYearId();
        mvc.perform(post("/api/finances/fee-schedules").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"academicYearId": "%s", "studyLevelId": "%s", "feeType": "OTHER", "amount": 1000.001,
                         "installmentsCount": 1}
                        """.formatted(yearId, levelId))).andExpect(status().isCreated());

        String refused = submit(levelId);
        String result = changeStatus(List.of(refused), "REJECTED", null, null);
        assertThat((List<?>) read(result, "$.failed")).hasSize(1);
        assertThat((String) read(result, "$.failed[0].code")).isEqualTo("preRegistration.reason");
        result = changeStatus(List.of(refused), "REJECTED", "Dossier incomplet", null);
        assertThat((List<?>) read(result, "$.done")).hasSize(1);

        String a = submit(levelId);
        String b = submit(levelId);
        changeStatus(List.of(a, b), "UNDER_REVIEW", null, null);
        result = changeStatus(List.of(a), "ACCEPTED", null, null);
        assertThat((String) read(result, "$.failed[0].code")).isEqualTo("preRegistration.paymentMode");

        String m2 = modeId("M2");
        result = changeStatus(List.of(a, b, refused), "ACCEPTED", null, m2);
        assertThat((List<?>) read(result, "$.done")).hasSize(2);
        assertThat((String) read(result, "$.failed[0].code")).isEqualTo("preRegistration.transition");

        String request = body(mvc.perform(get("/api/scolarite/pre-registrations/" + a).with(as("superadmin")))
                .andExpect(jsonPath("$.status").value("ACCEPTED"))
                .andExpect(jsonPath("$.paymentModeId").value(m2)));
        String studentId = read(request, "$.studentId");
        // The sign-in account is made after the commit, on another thread.
        org.mockito.Mockito.verify(keycloakAccounts, org.mockito.Mockito.timeout(10_000).atLeast(2)).create(
                org.mockito.ArgumentMatchers.matches("\\d{9}"), org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.eq("Sana"), org.mockito.ArgumentMatchers.eq("Trabelsi"),
                org.mockito.ArgumentMatchers.anyString());
        String enrollmentId = read(request, "$.enrollmentId");
        mvc.perform(get("/api/scolarite/students/" + studentId).with(as("superadmin")))
                .andExpect(jsonPath("$.matricule").value(org.hamcrest.Matchers.matchesPattern("\\d{9}")))
                .andExpect(jsonPath("$.person.nationalIdNumber").isNotEmpty());
        mvc.perform(get("/api/scolarite/students/" + studentId + "/enrollments").with(as("superadmin")))
                .andExpect(jsonPath("$[0].status").value("PENDING"));

        // M2: four installments in the year (25 + 15 + 15 + 15 %) and 30 % after the diploma, to the millime.
        String account = body(mvc.perform(get("/api/finances/students/" + studentId + "/account")
                .with(as("superadmin"))).andExpect(status().isOk()));
        List<Map<String, Object>> installments = read(account, "$.plans[0].installments");
        assertThat(installments).hasSize(5);
        assertThat(installments.get(4).get("deferred")).isEqualTo(true);
        assertThat(installments.get(4).get("dueDate")).isNull();
        BigDecimal total = new BigDecimal(read(account, "$.plans[0].totalAmount").toString());
        BigDecimal sum = installments.stream().map(i -> new BigDecimal(i.get("amount").toString()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(sum).isEqualByComparingTo(total);
        // The total is the sum of the level's fees, which the plan lists.
        List<Map<String, Object>> fees = read(account, "$.plans[0].fees");
        assertThat(fees).isNotEmpty();
        assertThat(fees.stream().map(f -> new BigDecimal(f.get("amount").toString())).reduce(BigDecimal.ZERO,
                BigDecimal::add)).isEqualByComparingTo(total);

        // A deferred installment gets no reminder.
        String deferredId = (String) installments.get(4).get("id");
        mvc.perform(post("/api/finances/installments/" + deferredId + "/reminders").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"channel\": \"EMAIL\"}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("reminder.deferred"));

        // Change to M1 before any payment: everything due in the year.
        String planId = read(account, "$.plans[0].id");
        mvc.perform(put("/api/finances/fee-plans/" + planId + "/payment-mode").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"paymentModeId\": \"" + modeId("M1") + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.installments.length()").value(4))
                .andExpect(jsonPath("$.installments[?(@.deferred == true)]").isEmpty());

        // An accepted request cannot be deleted; a refused one can.
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .delete("/api/archive/PreRegistrationRequest/" + a).with(as("superadmin")))
                .andExpect(status().isUnprocessableContent());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .delete("/api/archive/PreRegistrationRequest/" + refused).with(as("superadmin")))
                .andExpect(status().is2xxSuccessful());

        // Validating the enrollment: the class of its level; the request is then converted.
        mvc.perform(post("/api/scolarite/enrollments/" + enrollmentId + "/validate").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"schoolClassId\": \"" + demoClassId() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ENROLLED"));
        mvc.perform(get("/api/scolarite/pre-registrations/" + a).with(as("superadmin")))
                .andExpect(jsonPath("$.status").value("CONVERTED"));
        mvc.perform(post("/api/scolarite/enrollments/" + enrollmentId + "/validate").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"schoolClassId\": \"" + demoClassId() + "\"}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("enrollment.notPending"));
    }

    @Test
    void blockedStudentSeesTheReasonUntilUnblocked() throws Exception {
        String studentId = read(body(mvc.perform(get("/api/student/profile").with(as("student.demo")))),
                "$.student.id");
        mvc.perform(post("/api/administration/student-access/block").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentIds\": [\"" + studentId + "\"], \"reason\": \"\"}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("access.reason"));
        mvc.perform(post("/api/administration/student-access/block").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentIds\": [\"" + studentId + "\"], \"reason\": \"Frais impayés\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.changed").value(1));
        mvc.perform(get("/api/student/profile").with(as("student.demo")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("account.blocked"))
                .andExpect(jsonPath("$.reason").value("Frais impayés"));
        mvc.perform(get("/api/administration/student-access").with(as("superadmin")))
                .andExpect(jsonPath("$[?(@.studentId == '" + studentId + "')].active").value(false));
        // A blocked student gets no new password.
        mvc.perform(post("/api/administration/student-access/send").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentIds\": [\"" + studentId + "\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sent").value(0))
                .andExpect(jsonPath("$.blocked.length()").value(1));
        mvc.perform(post("/api/administration/student-access/unblock").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentIds\": [\"" + studentId + "\"]}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/student/profile").with(as("student.demo"))).andExpect(status().isOk());

        // Sending the sign-in details again: a new temporary password, unless the account has no email.
        String sent = body(mvc.perform(post("/api/administration/student-access/send").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentIds\": [\"" + studentId + "\"]}"))
                .andExpect(status().isOk()));
        int sentCount = read(sent, "$.sent");
        List<?> withoutEmail = read(sent, "$.withoutEmail");
        assertThat(sentCount + withoutEmail.size()).isEqualTo(1);
        if (sentCount == 1) {
            org.mockito.Mockito.verify(keycloakAccounts).resetPassword(org.mockito.ArgumentMatchers.any(),
                    org.mockito.ArgumentMatchers.anyString());
        }
    }

    @Test
    void paymentModesMustMakeAHundredPercent() throws Exception {
        mvc.perform(post("/api/finances/payment-modes").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"code": "M9", "label": "Test", "steps": [
                                  {"percent": 50, "dueMonth": 10, "dueDay": 15},
                                  {"percent": 40, "afterGraduation": true, "monthsAfterGraduation": 6}]}
                                """))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("paymentMode.total"));
        String created = body(mvc.perform(post("/api/finances/payment-modes").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"code": "m9", "label": "Test", "steps": [
                                  {"percent": 50, "dueMonth": 10, "dueDay": 31},
                                  {"percent": 50, "afterGraduation": true, "monthsAfterGraduation": 6}]}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("M9"))
                .andExpect(jsonPath("$.percentThisYear").value(50)));
        String id = read(created, "$.id");
        mvc.perform(post("/api/finances/payment-modes").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"code": "M9", "label": "Encore", "steps": [{"percent": 100, "dueMonth": 9, "dueDay": 1}]}
                                """))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("paymentMode.duplicate"));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .delete("/api/archive/PaymentMode/" + id).with(as("superadmin")))
                .andExpect(status().is2xxSuccessful());
    }
}
