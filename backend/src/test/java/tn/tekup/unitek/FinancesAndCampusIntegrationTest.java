package tn.tekup.unitek;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import tn.tekup.unitek.shared.tenant.TenantContext;
import tn.tekup.unitek.support.IntegrationTest;
import tn.tekup.unitek.vieetablissement.domain.SurveyResponse;
import tn.tekup.unitek.vieetablissement.domain.SurveyResponseRepository;

class FinancesAndCampusIntegrationTest extends IntegrationTest {

    @Autowired
    SurveyResponseRepository surveyResponses;

    @Test
    void feesAreSplitIntoInstallmentsAndPaymentsPayTheOldestFirst() throws Exception {
        String yearId = currentYearId();
        String levelId = demoStudyLevelId();
        String fee = """
                {"academicYearId": "%s", "studyLevelId": "%s", "feeType": "%s", "amount": %s,
                 "installmentsCount": %s}
                """;
        mvc.perform(post("/api/finances/fee-schedules").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content(fee.formatted(yearId, levelId, "TUITION", "6000", "10")))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/finances/fee-schedules").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content(fee.formatted(yearId, levelId, "REGISTRATION", "300", "1")))
                .andExpect(status().isCreated());

        String studentId = read(body(mvc.perform(get("/api/student/profile").with(as("student.demo")))), "$.student.id");
        mvc.perform(post("/api/finances/students/" + studentId + "/fee-plan").with(as("superadmin")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.totalAmount").value(6300.0))
                .andExpect(jsonPath("$.installments.length()").value(10))
                .andExpect(jsonPath("$.installments[0].amount").value(630.0))
                .andExpect(jsonPath("$.installments[0].dueDate").value("2026-09-15"));
        mvc.perform(post("/api/finances/students/" + studentId + "/fee-plan").with(as("superadmin")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("feePlan.exists"));

        String payment = "{\"studentId\": \"" + studentId + "\", \"amount\": %s, \"method\": \"CASH\"}";
        mvc.perform(post("/api/finances/payments").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content(payment.formatted("999999")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("payment.tooMuch"));
        mvc.perform(post("/api/finances/payments").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content(payment.formatted("1000")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.receiptNumber").value(org.hamcrest.Matchers.startsWith("REC-")));
        mvc.perform(get("/api/student/payments").with(as("student.demo")))
                .andExpect(jsonPath("$.plans[0].paidAmount").value(1000.0))
                .andExpect(jsonPath("$.plans[0].installments[0].status").value("PAID"))
                .andExpect(jsonPath("$.plans[0].installments[1].status").value("PARTIALLY_PAID"))
                .andExpect(jsonPath("$.payments[0].amount").value(1000.0));

        String overdue = body(mvc.perform(get("/api/finances/installments/overdue").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].matricule", hasItem("DEMO-0001"))));
        List<String> overdueIds = read(overdue, "$[?(@.matricule == 'DEMO-0001')].id");
        mvc.perform(post("/api/finances/installments/" + overdueIds.getFirst() + "/reminders").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"channel\": \"SMS\", \"message\": \"Rappel\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.level").value(1));

        // A student enrolled after the fees were set gets a plan automatically.
        String newStudent = read(body(mvc.perform(post("/api/scolarite/students").with(as("superadmin"))
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"matricule": "F-2001", "person": {"firstName": "Sara", "lastName": "Mabrouk"}}
                        """))), "$.id");
        mvc.perform(post("/api/scolarite/students/" + newStudent + "/enrollments").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"schoolClassId": "%s", "enrollmentType": "NEW", "enrollmentDate": "2026-09-01"}
                                """.formatted(demoClassId())))
                .andExpect(status().isCreated());
        mvc.perform(get("/api/finances/students/" + newStudent + "/account").with(as("superadmin")))
                .andExpect(jsonPath("$.plans[0].totalAmount").value(6300.0));
    }

    @Test
    void onlyTheSuperAdminApprovesAMonthTheTeacherHasNotValidated() throws Exception {
        String teacherId = read(body(mvc.perform(get("/api/teacher/profile").with(as("teacher.demo")))), "$.id");
        String statement = "/api/finances/statements/" + teacherId + "/2026-09";

        // A finance officer may approve months, but not one the teacher has not validated yet.
        String role = read(body(mvc.perform(post("/api/administration/roles").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"name": "Responsable honoraires", "description": "Approuve les états",
                                 "permissionPolicy": "DENY_ALL_BY_DEFAULT"}
                                """))
                .andExpect(status().isCreated())), "$.id");
        mvc.perform(put("/api/administration/roles/" + role + "/layers").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"description": "Approuve les états", "visibleModules": ["FINANCES"],
                                 "typePermissions": [
                                   {"targetType": "TeacherStatement", "read": "ALLOW", "write": "ALLOW",
                                    "create": "INHERIT", "delete": "INHERIT", "navigate": "INHERIT"}],
                                 "navigationPermissions": [], "deniedActions": []}
                                """))
                .andExpect(status().isOk());
        String officer = signIn("scolarite.agent");
        mvc.perform(post("/api/administration/users/" + officer + "/roles").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"roleId\":\"" + role + "\"}"))
                .andExpect(status().isOk());
        mvc.perform(post(statement + "/approve").with(as("scolarite.agent")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("statement.teacherFirst"));
        mvc.perform(post(statement + "/teacher-approve").with(as("scolarite.agent")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("statement.superAdminOnly"));

        // The Super Admin validates it for the teacher, then the direction approves it.
        mvc.perform(post(statement + "/approve").with(as("superadmin")))
                .andExpect(jsonPath("$.code").value("statement.teacherFirst"));
        mvc.perform(post(statement + "/teacher-approve").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("TEACHER_APPROVED"))
                .andExpect(jsonPath("$.teacherApprovedAt").isNotEmpty());
        mvc.perform(post(statement + "/approve").with(as("scolarite.agent")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));
        // Each approval can be taken back, the direction's first.
        mvc.perform(post(statement + "/teacher-disapprove").with(as("superadmin")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("statement.approved"));
        mvc.perform(post(statement + "/disapprove").with(as("superadmin")))
                .andExpect(jsonPath("$.status").value("TEACHER_APPROVED"));
        mvc.perform(post(statement + "/teacher-disapprove").with(as("scolarite.agent")))
                .andExpect(jsonPath("$.code").value("statement.superAdminOnly"));
        mvc.perform(post(statement + "/teacher-disapprove").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andExpect(jsonPath("$.teacherApprovedAt").isEmpty());

        // A month still to come holds no work done: nobody validates it or reminds the teacher about it yet.
        String later = java.time.YearMonth.now().plusMonths(2).toString();
        String future = "/api/finances/statements/" + teacherId + "/" + later;
        mvc.perform(post(future + "/teacher-approve").with(as("superadmin")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("statement.notStarted"));
        mvc.perform(post(future + "/remind").with(as("superadmin")))
                .andExpect(jsonPath("$.code").value("statement.notStarted"));
        mvc.perform(post("/api/teacher/statements/" + later + "/approve").with(as("teacher.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("statement.notStarted"));
    }

    @Test
    void onlyApprovedMonthsArePaidInTheSemesterSheet() throws Exception {
        String sessionId = read(body(mvc.perform(get("/api/teacher/sessions?from=2026-11-02&to=2026-11-02")
                .with(as("teacher.demo")))), "$[0].id");
        mvc.perform(get("/api/teacher/sessions/" + sessionId + "/attendance").with(as("teacher.demo")));
        mvc.perform(post("/api/teacher/sessions/" + sessionId + "/attendance/confirm").with(as("teacher.demo")))
                .andExpect(status().isOk());
        String teacherId = read(body(mvc.perform(get("/api/teacher/profile").with(as("teacher.demo")))), "$.id");
        String hoursId = read(body(mvc.perform(get("/api/assiduite/teacher-hours?teacherId=" + teacherId
                + "&from=2026-11-02&to=2026-11-02").with(as("superadmin")))), "$[0].id");

        String request = "{\"teacherId\": \"" + teacherId + "\", \"from\": \"2026-11-02\", \"to\": \"2026-11-02\"}";
        mvc.perform(post("/api/finances/teacher-payments").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("teacherPayment.nothingToPay"));
        mvc.perform(post("/api/assiduite/teacher-hours/" + hoursId + "/validate").with(as("superadmin")))
                .andExpect(status().isOk());

        // The demo teacher is permanent: his day hours are covered by his salary.
        mvc.perform(post("/api/finances/teacher-payments").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("teacherPayment.nothingToPay"));
        // His month says so on the session: included in his charge, with the hours done against his grade's.
        String included = body(mvc.perform(get("/api/teacher/statements/2026-11").with(as("teacher.demo")))
                .andExpect(jsonPath("$.chargeHours").isNumber()));
        List<String> notes = read(included, "$.sessions[?(@.sessionId == '" + sessionId + "')].payNote");
        assertThat(notes.getFirst()).startsWith("Inclus dans votre charge (");

        setEmploymentType(teacherId, "PERMANENT", "VISITING");
        try {
            String semesterId = read(body(mvc.perform(get("/api/teacher/periods").with(as("teacher.demo")))),
                    "$[0].id");
            String semester = "{\"academicPeriodId\": \"" + semesterId + "\"}";
            String mine = "$[?(@.teacherId == '" + teacherId + "')]";
            String statement = "/api/finances/statements/" + teacherId + "/2026-11";

            // The teacher sees his month: the session, its 90 minutes counted, waiting for his answer.
            String month = body(mvc.perform(get("/api/teacher/statements/2026-11").with(as("teacher.demo")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("OPEN")));
            List<Integer> counted = read(month, "$.sessions[?(@.sessionId == '" + sessionId + "')].countedMinutes");
            assertThat(counted).containsExactly(90);

            // A month not approved is not paid.
            mvc.perform(post("/api/finances/teacher-payments/generate").with(as("superadmin"))
                            .contentType(MediaType.APPLICATION_JSON).content(semester))
                    .andExpect(jsonPath(mine).isEmpty());

            // The staff can remind him to approve it while it waits for him.
            mvc.perform(post(statement + "/remind").with(as("superadmin")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("OPEN"))
                    .andExpect(jsonPath("$.reminderSentAt").isNotEmpty());
            // Not again until he reads it.
            mvc.perform(post(statement + "/remind").with(as("superadmin")))
                    .andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.code").value("statement.reminderPending"));
            mvc.perform(post("/api/me/notifications/read-all").with(as("teacher.demo")))
                    .andExpect(status().is2xxSuccessful());
            mvc.perform(get(statement).with(as("superadmin")))
                    .andExpect(jsonPath("$.reminderSentAt").isEmpty());
            mvc.perform(post(statement + "/remind").with(as("superadmin")))
                    .andExpect(status().isOk());

            // He claims the session: the direction cannot approve until the claim is fixed.
            mvc.perform(post("/api/teacher/statements/2026-11/claim").with(as("teacher.demo"))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"lines\": [{\"kind\": \"TEACHING\", \"sourceId\": \"" + sessionId
                                    + "\", \"comment\": \"Séance de 2 h, pas 1,5 h\"}]}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("CLAIMED"))
                    .andExpect(jsonPath("$.claims").value(1));
            // The staff who handle teacher fees get a notification that opens his month.
            List<String> links = read(body(mvc.perform(get("/api/me/notifications").with(as("superadmin")))),
                    "$[?(@.title == 'Réclamation sur un état de réalisation')].link");
            assertThat(links).contains("/honoraires/etats/" + teacherId + "/2026-11");
            mvc.perform(post(statement + "/approve").with(as("superadmin")))
                    .andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.code").value("statement.claimed"));

            // The staff correct the duration and send the month back; he validates it; the direction approves it.
            String corrected = body(mvc.perform(put(statement + "/items").with(as("superadmin"))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"kind\": \"TEACHING\", \"sourceId\": \"" + sessionId + "\", \"minutes\": 120}"))
                    .andExpect(status().isOk()));
            List<Boolean> flags = read(corrected, "$.sessions[?(@.sessionId == '" + sessionId + "')].corrected");
            assertThat(flags).containsExactly(true);
            mvc.perform(post(statement + "/reopen").with(as("superadmin")))
                    .andExpect(jsonPath("$.status").value("OPEN"))
                    .andExpect(jsonPath("$.claims").value(0));
            // His notification opens the month in his portal.
            mvc.perform(get("/api/me/notifications").with(as("teacher.demo")))
                    .andExpect(jsonPath("$[0].link").value("/etats?mois=2026-11"));

            // A problem on the whole month (a missing jury...) is claimed without a flagged line, never empty.
            mvc.perform(post("/api/teacher/statements/2026-11/claim").with(as("teacher.demo"))
                            .contentType(MediaType.APPLICATION_JSON).content("{\"lines\": []}"))
                    .andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.code").value("statement.claimEmpty"));
            mvc.perform(post("/api/teacher/statements/2026-11/claim").with(as("teacher.demo"))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"lines\": [], \"comment\": \"[Jury PFE manquant] Jury du 27 nov.\"}"))
                    .andExpect(jsonPath("$.status").value("CLAIMED"))
                    .andExpect(jsonPath("$.teacherComment").value("[Jury PFE manquant] Jury du 27 nov."));
            mvc.perform(post(statement + "/reopen").with(as("superadmin")))
                    .andExpect(jsonPath("$.status").value("OPEN"));
            mvc.perform(post("/api/teacher/statements/2026-11/approve").with(as("teacher.demo"))
                            .contentType(MediaType.APPLICATION_JSON).content("{\"comment\": \"OK\"}"))
                    .andExpect(jsonPath("$.status").value("TEACHER_APPROVED"));
            // He can take his approval back until the direction approves; then he approves again.
            mvc.perform(post(statement + "/remind").with(as("superadmin")))
                    .andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.code").value("statement.notOpen"));
            mvc.perform(post("/api/teacher/statements/2026-11/withdraw").with(as("teacher.demo")))
                    .andExpect(jsonPath("$.status").value("OPEN"));
            mvc.perform(post("/api/teacher/statements/2026-11/approve").with(as("teacher.demo"))
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(jsonPath("$.status").value("TEACHER_APPROVED"));
            mvc.perform(post(statement + "/approve").with(as("superadmin")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("APPROVED"));
            mvc.perform(post("/api/teacher/statements/2026-11/withdraw").with(as("teacher.demo")))
                    .andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.code").value("statement.approved"));

            // The semester sheet now pays the corrected 2 h at the day price (45 TND), ready to pay.
            String sheets = body(mvc.perform(post("/api/finances/teacher-payments/generate").with(as("superadmin"))
                            .contentType(MediaType.APPLICATION_JSON).content(semester))
                    .andExpect(status().isOk()));
            List<Double> amounts = read(sheets, mine + ".lines[?(@.sourceId == '" + hoursId + "')].amount");
            assertThat(amounts).containsExactly(90.0);
            List<String> states = read(sheets, mine + ".status");
            assertThat(states).containsExactly("CONFIRMED");
            List<String> ids = read(sheets, mine + ".id");
            String sheetId = ids.getFirst();
            // The list shows his matricule and when the sheet was sent; a confirmed sheet needs no reminder.
            List<String> numbers = read(sheets, mine + ".employeeNumber");
            assertThat(numbers.getFirst()).isNotBlank();
            List<String> sent = read(sheets, mine + ".createdAt");
            assertThat(sent.getFirst()).isNotBlank();
            mvc.perform(post("/api/finances/teacher-payments/" + sheetId + "/remind").with(as("superadmin")))
                    .andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.code").value("teacherPayment.notPending"));
            // Heures supplémentaires of a chosen year.
            mvc.perform(get("/api/finances/overtime?academicYearId=" + currentYearId()).with(as("superadmin")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[0].semesters").isArray());
            String november = "$[?(@.year == 2026 && @.month == 11)]";
            mvc.perform(get("/api/teacher/statements").with(as("teacher.demo")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath(november + ".payment").value("IN_SHEET"));

            // Once in a sheet, the month cannot be disapproved; the sheet is paid once.
            mvc.perform(post(statement + "/disapprove").with(as("superadmin")))
                    .andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.code").value("statement.inSheet"));
            mvc.perform(post("/api/finances/teacher-payments/" + sheetId + "/pay").with(as("superadmin")))
                    .andExpect(jsonPath("$.status").value("PAID"));

            // His months keep it as history, now paid: the teacher and the staff both see it.
            mvc.perform(get("/api/teacher/statements").with(as("teacher.demo")))
                    .andExpect(jsonPath(november + ".status").value("APPROVED"))
                    .andExpect(jsonPath(november + ".payment").value("PAID"))
                    .andExpect(jsonPath(november + ".paidAt").isNotEmpty())
                    .andExpect(jsonPath(november + ".paidAmount").value(90.0));
            mvc.perform(get("/api/finances/statements/" + teacherId).with(as("superadmin")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath(november + ".payment").value("PAID"));
            mvc.perform(get("/api/finances/statements?month=2026-11").with(as("superadmin")))
                    .andExpect(jsonPath(mine + ".payment").value("PAID"));
            mvc.perform(post("/api/finances/teacher-payments/generate").with(as("superadmin"))
                            .contentType(MediaType.APPLICATION_JSON).content(semester))
                    .andExpect(jsonPath(mine).isEmpty());

            // Heures supplémentaires: a vacataire owes no hours, so all his hours are extra.
            mvc.perform(get("/api/finances/overtime/" + teacherId).with(as("superadmin")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.permanent").value(false))
                    .andExpect(jsonPath("$.semesters[0].day.due").value(0));

            mvc.perform(post("/api/finances/teacher-payments/" + sheetId + "/cancel").with(as("superadmin")))
                    .andExpect(jsonPath("$.status").value("CANCELLED"));
            mvc.perform(post(statement + "/disapprove").with(as("superadmin")))
                    .andExpect(jsonPath("$.status").value("TEACHER_APPROVED"));
        } finally {
            setEmploymentType(teacherId, "VISITING", "PERMANENT");
        }
    }

    @Test
    void anonymousSurveyAnswersKeepNoAuthor() throws Exception {
        String survey = body(mvc.perform(post("/api/vie-etablissement/surveys").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"title": "Satisfaction cantine", "audience": "STUDENTS", "anonymous": true,
                                 "questions": [{"text": "Votre note ?", "questionType": "RATING", "required": true}]}
                                """))
                .andExpect(status().isCreated()));
        String surveyId = read(survey, "$.id");
        String questionId = read(survey, "$.questions[0].id");

        mvc.perform(get("/api/me/surveys").with(as("student.demo")))
                .andExpect(jsonPath("$[*].id", hasItem(surveyId)));
        mvc.perform(get("/api/me/surveys").with(as("teacher.demo")))
                .andExpect(jsonPath("$[*].id", not(hasItem(surveyId))));
        mvc.perform(post("/api/me/surveys/" + surveyId + "/responses").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"answers\": {}}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("survey.required"));
        mvc.perform(post("/api/me/surveys/" + surveyId + "/responses").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"answers\": {\"" + questionId + "\": \"4\"}}"))
                .andExpect(status().isCreated());

        String establishmentId = read(body(mvc.perform(get("/api/me").with(as("superadmin")))), "$.establishmentId");
        List<SurveyResponse> saved = TenantContext.callAs(UUID.fromString(establishmentId),
                () -> surveyResponses.findAllBySurvey_Id(UUID.fromString(surveyId)));
        assertThat(saved).hasSize(1);
        assertThat(saved.getFirst().getRespondentUserId()).isNull();
        assertThat(saved.getFirst().getCreatedByUserId()).isNull();
    }

    @Test
    void canteenInfirmaryAndEntryTickets() throws Exception {
        LocalDate tomorrow = LocalDate.now().plusDays(1);
        String menu = "{\"menuDate\": \"%s\", \"mealType\": \"LUNCH\", \"items\": \"Couscous\", \"price\": 2.5}";
        String menuId = read(body(mvc.perform(post("/api/vie-etablissement/canteen-menus").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(menu.formatted(tomorrow)))
                .andExpect(status().isCreated())), "$.id");
        String todayMenu = read(body(mvc.perform(post("/api/vie-etablissement/canteen-menus").with(as("superadmin"))
                .contentType(MediaType.APPLICATION_JSON).content(menu.formatted(LocalDate.now())))), "$.id");

        mvc.perform(get("/api/me/canteen-menus").with(as("student.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].id", hasItem(menuId)));
        String reservation = read(body(mvc.perform(post("/api/me/meal-reservations").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"menuId\": \"" + menuId + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("RESERVED"))), "$.id");
        mvc.perform(post("/api/me/meal-reservations").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"menuId\": \"" + menuId + "\"}"))
                .andExpect(jsonPath("$.code").value("canteen.alreadyReserved"));
        mvc.perform(post("/api/me/meal-reservations").with(as("student.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"menuId\": \"" + todayMenu + "\"}"))
                .andExpect(jsonPath("$.code").value("canteen.tooLate"));
        mvc.perform(get("/api/vie-etablissement/canteen-menus?menuDateFrom=" + tomorrow + "&menuDateTo=" + tomorrow)
                        .with(as("superadmin")))
                .andExpect(jsonPath("$[0].reserved").value(1));
        mvc.perform(delete("/api/me/meal-reservations/" + reservation).with(as("student.demo")))
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        String studentId = read(body(mvc.perform(get("/api/student/profile").with(as("student.demo")))), "$.student.id");
        mvc.perform(post("/api/vie-etablissement/infirmary-visits").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentId\": \"" + studentId + "\", \"reason\": \"Maux de tête\"}"))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/vie-etablissement/entry-tickets").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentId\": \"" + studentId + "\", \"reason\": \"LATE_ARRIVAL\"}"))
                .andExpect(status().isCreated());
        mvc.perform(get("/api/student/entry-tickets").with(as("student.demo")))
                .andExpect(jsonPath("$[0].reason").value("LATE_ARRIVAL"));
        mvc.perform(get("/api/vie-etablissement/infirmary-visits").with(as("student.demo")))
                .andExpect(status().isForbidden());
    }

    @Test
    void theStaffRemindsAndApprovesSeveralMonthsAtOnce() throws Exception {
        String teacherId = read(body(mvc.perform(get("/api/teacher/profile").with(as("teacher.demo")))), "$.id");
        String later = java.time.YearMonth.now().plusMonths(2).toString();
        String october = "{\"teacherId\": \"%s\", \"month\": \"2026-10\"}".formatted(teacherId);
        String batch = "{\"months\": [" + october + ", {\"teacherId\": \"%s\", \"month\": \"%s\"}]}"
                .formatted(teacherId, later);
        String mine = "$[?(@.teacherId == '" + teacherId + "')]";

        // Only the staff may act on months in a batch.
        mvc.perform(post("/api/finances/statements/approve").with(as("teacher.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content(batch))
                .andExpect(status().isForbidden());

        // A month waiting for its teacher is reminded once; a month still to come is skipped.
        mvc.perform(post("/api/finances/statements/remind").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(batch))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.done").value(1))
                .andExpect(jsonPath("$.skipped").value(1));
        mvc.perform(get("/api/finances/statements?month=2026-10").with(as("superadmin")))
                .andExpect(jsonPath(mine + ".reminderSentAt", not(hasItem(org.hamcrest.Matchers.nullValue()))))
                .andExpect(jsonPath(mine + ".supervisionAmount").isNotEmpty())
                .andExpect(jsonPath(mine + ".paidHours").isNotEmpty());
        mvc.perform(post("/api/finances/statements/remind").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(batch))
                .andExpect(jsonPath("$.done").value(0));

        // Only the months the teacher validated are approved.
        mvc.perform(post("/api/finances/statements/approve").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(batch))
                .andExpect(jsonPath("$.done").value(0))
                .andExpect(jsonPath("$.skipped").value(2));
        String statement = "/api/finances/statements/" + teacherId + "/2026-10";
        mvc.perform(post(statement + "/teacher-approve").with(as("superadmin"))).andExpect(status().isOk());
        mvc.perform(post("/api/finances/statements/approve").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(batch))
                .andExpect(jsonPath("$.done").value(1))
                .andExpect(jsonPath("$.skipped").value(1));
        mvc.perform(get("/api/finances/statements?month=2026-10").with(as("superadmin")))
                .andExpect(jsonPath(mine + ".status", hasItem("APPROVED")))
                .andExpect(jsonPath(mine + ".directionApprovedAt").isNotEmpty());

        // Back to open, so the semester sheet of the other tests holds no approved month.
        mvc.perform(post(statement + "/disapprove").with(as("superadmin"))).andExpect(status().isOk());
        mvc.perform(post(statement + "/teacher-disapprove").with(as("superadmin")))
                .andExpect(jsonPath("$.status").value("OPEN"));
    }

    @Test
    void aVacataireTurnedPermanentIsPaidAsAVacataireUntilHisContractWeek() throws Exception {
        String teacherId = read(body(mvc.perform(get("/api/teacher/profile").with(as("teacher.demo")))), "$.id");
        String before = validatedSession(teacherId, "2026-10-12");
        String after = validatedSession(teacherId, "2026-10-19");

        setEmploymentType(teacherId, "PERMANENT", "VISITING");
        try {
            // A vacataire of grade Assistant (40 TND/h) signs as a Maître assistant (45 TND/h).
            String visiting = body(mvc.perform(get("/api/pedagogie/teachers/" + teacherId).with(as("superadmin"))));
            mvc.perform(put("/api/pedagogie/teachers/" + teacherId).with(as("superadmin"))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(visiting.replace("\"gradeCode\":\"MA\"", "\"gradeCode\":\"AS\"")))
                    .andExpect(jsonPath("$.gradeCode").value("AS"));
            String teacher = body(mvc.perform(get("/api/pedagogie/teachers/" + teacherId).with(as("superadmin"))))
                    .replace("\"employmentType\":\"VISITING\"", "\"employmentType\":\"PERMANENT\"")
                    .replace("\"gradeCode\":\"AS\"", "\"gradeCode\":\"MA\"");
            // The contract starts on the first day of a week.
            mvc.perform(put("/api/pedagogie/teachers/" + teacherId).with(as("superadmin"))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(teacher.replace("\"permanentSince\":null", "\"permanentSince\":\"2026-10-21\"")))
                    .andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.code").value("teacher.permanentSinceMonday"));
            mvc.perform(put("/api/pedagogie/teachers/" + teacherId).with(as("superadmin"))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(teacher.replace("\"permanentSince\":null", "\"permanentSince\":\"2026-10-19\"")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.permanentSince").value("2026-10-19"))
                    .andExpect(jsonPath("$.gradeCode").value("MA"))
                    .andExpect(jsonPath("$.visitingGradeCode").value("AS"));

            // The week before his contract he taught as a vacataire, and is paid as one; from the contract's
            // Monday his day hours fill his charge.
            String october = body(mvc.perform(get("/api/teacher/statements/2026-10").with(as("teacher.demo")))
                    .andExpect(jsonPath("$.permanentSince").value("2026-10-19"))
                    // Weeks taught as a vacataire are not owed: his charge is less than his grade's 192 h.
                    .andExpect(jsonPath("$.chargeHours").value(org.hamcrest.Matchers.lessThan(192.0))));
            List<String> beforeNote = read(october, "$.sessions[?(@.sessionId == '" + before + "')].payNote");
            List<Double> beforeAmount = read(october, "$.sessions[?(@.sessionId == '" + before + "')].amount");
            List<String> afterNote = read(october, "$.sessions[?(@.sessionId == '" + after + "')].payNote");
            List<Object> afterAmount = read(october, "$.sessions[?(@.sessionId == '" + after + "')].amount");
            assertThat(beforeNote.getFirst()).startsWith("Payé comme vacataire");
            assertThat(beforeAmount.getFirst()).isPositive();
            // His weeks as a vacataire are priced at the grade he had then.
            List<Double> beforeRate = read(october, "$.sessions[?(@.sessionId == '" + before + "')].rate");
            assertThat(beforeRate.getFirst()).isEqualTo(40.0);
            assertThat(afterNote.getFirst()).startsWith("Inclus dans votre charge (");
            assertThat(afterAmount.getFirst()).isNull();
        } finally {
            setEmploymentType(teacherId, "PERMANENT", "VISITING");
            setEmploymentType(teacherId, "VISITING", "PERMANENT");
        }
    }

    /** The demo teacher's first session of a day, with its attendance call confirmed and its hours validated. */
    private String validatedSession(String teacherId, String day) throws Exception {
        String sessionId = read(body(mvc.perform(get("/api/teacher/sessions?from=" + day + "&to=" + day)
                .with(as("teacher.demo")))), "$[0].id");
        mvc.perform(get("/api/teacher/sessions/" + sessionId + "/attendance").with(as("teacher.demo")));
        mvc.perform(post("/api/teacher/sessions/" + sessionId + "/attendance/confirm").with(as("teacher.demo")))
                .andExpect(status().isOk());
        String hoursId = read(body(mvc.perform(get("/api/assiduite/teacher-hours?teacherId=" + teacherId
                + "&from=" + day + "&to=" + day).with(as("superadmin")))), "$[0].id");
        mvc.perform(post("/api/assiduite/teacher-hours/" + hoursId + "/validate").with(as("superadmin")))
                .andExpect(status().isOk());
        return sessionId;
    }
}
