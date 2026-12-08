package tn.tekup.unitek;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;
import tn.tekup.unitek.reunions.service.ReunionsReminders;
import tn.tekup.unitek.shared.tenant.TenantContext;
import tn.tekup.unitek.support.IntegrationTest;

class ReunionsIntegrationTest extends IntegrationTest {

    @Autowired
    ReunionsReminders reminders;

    @Test
    void typesOfTheSpecificationAreSeededWithTheDafOnesInactive() throws Exception {
        String types = body(mvc.perform(get("/api/reunions/types").with(as("teacher.demo"))).andExpect(status().isOk()));
        assertThat((List<String>) read(types, "$[*].code")).contains("GOV-01", "ACA-10", "ADM-09").hasSizeGreaterThanOrEqualTo(23);
        assertThat((List<Boolean>) read(types, "$[?(@.code == 'ADM-01')].active")).containsExactly(false);
        assertThat((List<Boolean>) read(types, "$[?(@.code == 'ADM-04')].active")).containsExactly(false);
        assertThat((List<String>) read(types, "$[?(@.code == 'ACA-03')].frequencyHint")).containsExactly("2 par semestre");
        mvc.perform(get("/api/reunions/tags").with(as("teacher.demo")))
                .andExpect(jsonPath("$[?(@.label == 'À intégrer au RAA')]").isNotEmpty());
        // A teacher cannot change the types.
        mvc.perform(post("/api/reunions/types").with(as("teacher.demo")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"code\":\"X-1\",\"label\":\"X\",\"active\":true}")).andExpect(status().isForbidden());
        // An inactive type cannot be planned.
        String adm01 = ((List<String>) read(types, "$[?(@.code == 'ADM-01')].id")).getFirst();
        mvc.perform(post("/api/reunions/meetings").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content(create(adm01, "Coordination", LocalDate.now().plusDays(3), "\"recurrence\":\"NONE\"")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("meeting.typeInactive"));
    }

    @Test
    void departmentsGroupTeachersForTheParticipantPicker() throws Exception {
        String department = body(mvc.perform(post("/api/parametrage/departments").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"info\",\"name\":\"Informatique\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("INFO")));
        String departmentId = read(department, "$.id");
        mvc.perform(post("/api/parametrage/departments").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"INFO\",\"name\":\"Autre\"}"))
                .andExpect(status().isUnprocessableContent());
        String teacherId = read(body(mvc.perform(get("/api/teacher/profile").with(as("teacher.demo")))), "$.id");
        String teacher = body(mvc.perform(get("/api/pedagogie/teachers/" + teacherId).with(as("superadmin"))));
        mvc.perform(put("/api/pedagogie/teachers/" + teacherId).with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(teacher.replaceAll("\"departmentId\":(null|\"[^\"]*\")",
                                "\"departmentId\":\"" + departmentId + "\"")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.departmentId").value(departmentId));

        String picker = body(mvc.perform(get("/api/me/recipients?mode=meeting").with(as("superadmin")))
                .andExpect(status().isOk()));
        List<Integer> count = read(picker, "$.tabs[?(@.id == 'ens')].sections[?(@.title == 'Par département')]"
                + ".items[?(@.key == 'ens:dep:" + departmentId + "')].count");
        assertThat(count).containsExactly(1);
        assertThat((List<String>) read(picker, "$.tabs[?(@.id == 'staff')].sections[*].title")).contains("Par fonction");
        // Students organise no meeting.
        mvc.perform(get("/api/me/recipients?mode=meeting").with(as("student.demo")))
                .andExpect(jsonPath("$.tabs").isEmpty());
        // The archive is browsed by academic year: every signed-in person reads them, through the module.
        mvc.perform(get("/api/reunions/academic-years").with(as("teacher.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].code").isNotEmpty());
        mvc.perform(get("/api/reunions/departments").with(as("teacher.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.code == 'INFO')].name").value("Informatique"));
    }

    @Test
    void meetingGoesFromPlanningToPublishedMinutesAndFollowedActions() throws Exception {
        String teacherUser = signIn("teacher.demo");
        String teacherId = read(body(mvc.perform(get("/api/teacher/profile").with(as("teacher.demo")))), "$.id");
        String typeId = typeId("ACA-01");
        String tagId = ((List<String>) read(body(mvc.perform(get("/api/reunions/tags").with(as("superadmin")))),
                "$[?(@.label == 'À intégrer au RAA')].id")).getFirst();
        String project = body(mvc.perform(post("/api/reunions/projects").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"acc-cti\",\"name\":\"Accréditation CTI\",\"active\":true}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.code").value("ACC-CTI")));
        String projectId = read(project, "$.id");

        // Weekly for three weeks, the teacher invited, with an ordre du jour.
        LocalDate first = LocalDate.now().plusDays(2);
        String created = body(mvc.perform(post("/api/reunions/meetings").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"meeting": {"title": "Réunion du département", "purpose": "Préparer le semestre",
                                  "typeId": "%s", "projectId": "%s", "meetingDate": "%s", "startsAt": "09:00",
                                  "endsAt": "10:30", "locationKind": "REMOTE", "videoLink": "https://teams.example/abc",
                                  "writerUserId": "%s", "confidential": false},
                                 "recurrence": "WEEKLY", "repeatUntil": "%s",
                                 "requiredKeys": ["ens:%s"],
                                 "guests": [{"name": "Leila Haddad", "email": "leila@partner.test", "required": false}],
                                 "agenda": [{"title": "Bilan", "durationMinutes": 20},
                                            {"title": "Emplois du temps", "presenterUserId": "%s", "durationMinutes": 30}]}
                                """.formatted(typeId, projectId, first, teacherUser, first.plusWeeks(2), teacherId,
                                teacherUser)))
                .andExpect(status().isCreated()));
        assertThat((List<String>) read(created, "$[*].meetingDate")).hasSize(3);
        String meetingId = read(created, "$[0].id");
        String laterId = read(created, "$[2].id");

        // The teacher sees it, with the ordre du jour, and answers.
        String detail = body(mvc.perform(get("/api/reunions/meetings/" + meetingId).with(as("teacher.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.meeting.myRole").value("WRITER"))
                .andExpect(jsonPath("$.agenda.length()").value(2))
                .andExpect(jsonPath("$.participants.length()").value(3))
                .andExpect(jsonPath("$.flags.canWriteMinutes").value(true))
                .andExpect(jsonPath("$.flags.canManage").value(false))
                .andExpect(jsonPath("$.flags.seriesSize").value(3)));
        assertThat((List<String>) read(detail, "$.participants[?(@.kind == 'ext')].name")).containsExactly("Leila Haddad");
        mvc.perform(get("/api/me/notifications").with(as("teacher.demo")))
                .andExpect(jsonPath("$[?(@.type == 'MEETING')]").isNotEmpty());
        mvc.perform(post("/api/reunions/meetings/" + meetingId + "/respond").with(as("teacher.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"response\":\"ACCEPTED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.meeting.myResponse").value("ACCEPTED"));
        // The teacher is not the organiser: no change of the meeting.
        mvc.perform(post("/api/reunions/meetings/" + meetingId + "/agenda").with(as("teacher.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Divers\"}"))
                .andExpect(status().isForbidden());

        // Documents: a file, then its second version, both kept.
        UUID fileId = UUID.randomUUID();
        when(fileStorage.store(any(MultipartFile.class), anyLong(), any())).thenReturn(fileId);
        String withDoc = body(mvc.perform(multipart("/api/reunions/meetings/" + meetingId + "/documents")
                        .file(new MockMultipartFile("file", "bilan.pdf", "application/pdf", new byte[] {1}))
                        .param("title", "Bilan du semestre").with(as("superadmin")))
                .andExpect(status().isOk()));
        String key = read(withDoc, "$.documents[0].documentKey");
        mvc.perform(multipart("/api/reunions/meetings/" + meetingId + "/documents")
                        .file(new MockMultipartFile("file", "bilan-v2.pdf", "application/pdf", new byte[] {2}))
                        .param("documentKey", key).with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.documents[0].versions.length()").value(2))
                .andExpect(jsonPath("$.documents[0].versions[0].versionNumber").value(2));

        // Postponed by an hour: shows as reportée, in the history.
        mvc.perform(post("/api/reunions/meetings/" + meetingId + "/postpone").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"meetingDate\":\"%s\",\"startsAt\":\"10:00\",\"endsAt\":\"11:30\",\"reason\":\"Salle occupée\"}"
                                .formatted(first)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.meeting.status").value("POSTPONED"))
                .andExpect(jsonPath("$.history[0].operation").value("POSTPONED"));

        // Attendance, then the minutes written by the teacher, with a RAA tag.
        String participants = body(mvc.perform(get("/api/reunions/meetings/" + meetingId).with(as("superadmin"))));
        String teacherParticipant = ((List<String>) read(participants,
                "$.participants[?(@.userId == '" + teacherUser + "')].id")).getFirst();
        String guest = ((List<String>) read(participants, "$.participants[?(@.kind == 'ext')].id")).getFirst();
        mvc.perform(put("/api/reunions/meetings/" + meetingId + "/attendance").with(as("teacher.demo"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"lines\":[{\"participantId\":\"%s\",\"attendance\":\"PRESENT\"},{\"participantId\":\"%s\",\"attendance\":\"EXCUSED\",\"reason\":\"Déplacement\"}]}"
                                .formatted(teacherParticipant, guest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.meeting.present").value(1));
        String item = ((List<String>) read(participants, "$.agenda[?(@.title == 'Bilan')].id")).getFirst();
        mvc.perform(put("/api/reunions/meetings/" + meetingId + "/minutes").with(as("teacher.demo"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"summary": "Bon semestre.", "entries": [
                                  {"kind": "POINT", "agendaItemId": "%s", "text": "Taux de réussite de 92 %%"},
                                  {"kind": "ACHIEVEMENT", "text": "Nouveau laboratoire IA", "tagIds": ["%s"]}]}
                                """.formatted(item, tagId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.minutes.status").value("DRAFT"))
                .andExpect(jsonPath("$.minutes.entries[1].tags[0]").value("À intégrer au RAA"));
        mvc.perform(post("/api/reunions/meetings/" + meetingId + "/minutes/submit").with(as("teacher.demo")))
                .andExpect(jsonPath("$.minutes.status").value("IN_REVIEW"));
        // Sent back for correction by the organiser, corrected, sent again, approved, validated, published.
        mvc.perform(post("/api/reunions/meetings/" + meetingId + "/minutes/review").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"verdict\":\"CHANGES_REQUESTED\"}"))
                .andExpect(status().isUnprocessableContent());
        mvc.perform(post("/api/reunions/meetings/" + meetingId + "/minutes/review").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"verdict\":\"CHANGES_REQUESTED\",\"comment\":\"Ajouter le taux d'absences\"}"))
                .andExpect(jsonPath("$.minutes.status").value("DRAFT"));
        mvc.perform(post("/api/reunions/meetings/" + meetingId + "/minutes/submit").with(as("teacher.demo")))
                .andExpect(jsonPath("$.minutes.status").value("IN_REVIEW"));
        mvc.perform(post("/api/reunions/meetings/" + meetingId + "/minutes/validate").with(as("teacher.demo")))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/reunions/meetings/" + meetingId + "/minutes/publish").with(as("superadmin")))
                .andExpect(status().isUnprocessableContent());
        mvc.perform(post("/api/reunions/meetings/" + meetingId + "/minutes/validate").with(as("superadmin")))
                .andExpect(jsonPath("$.minutes.status").value("VALIDATED"));
        mvc.perform(post("/api/reunions/meetings/" + meetingId + "/minutes/publish").with(as("superadmin")))
                .andExpect(jsonPath("$.minutes.status").value("PUBLISHED"));
        mvc.perform(get("/api/me/notifications").with(as("teacher.demo")))
                .andExpect(jsonPath("$[?(@.title =~ /Compte rendu publié.*/)]").isNotEmpty());
        // Reopened for a correction: version 2.
        mvc.perform(post("/api/reunions/meetings/" + meetingId + "/minutes/reopen").with(as("superadmin")))
                .andExpect(jsonPath("$.minutes.status").value("DRAFT"))
                .andExpect(jsonPath("$.minutes.versionNumber").value(2));

        // A decision and its action, given to the teacher, who reports progress.
        String withDecision = body(mvc.perform(post("/api/reunions/meetings/" + meetingId + "/decisions")
                        .with(as("teacher.demo")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"text\":\"Ouvrir un module IA\",\"tagIds\":[\"%s\"]}".formatted(tagId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.decisions[0].status").value("PENDING"))
                .andExpect(jsonPath("$.decisions[0].projectName").value("ACC-CTI · Accréditation CTI")));
        String decisionId = read(withDecision, "$.decisions[0].id");
        String withAction = body(mvc.perform(post("/api/reunions/meetings/" + meetingId + "/actions")
                        .with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"description\":\"Rédiger le syllabus\",\"ownerUserId\":\"%s\",\"dueDate\":\"%s\",\"priority\":\"HIGH\",\"decisionId\":\"%s\"}"
                                .formatted(teacherUser, LocalDate.now().minusDays(1), decisionId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.actions[0].overdue").value(true)));
        String actionId = read(withAction, "$.actions[0].id");
        // Someone outside the meeting cannot own an action.
        mvc.perform(post("/api/reunions/meetings/" + meetingId + "/actions").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"description\":\"X\",\"ownerUserId\":\"%s\",\"dueDate\":\"%s\"}"
                                .formatted(UUID.randomUUID(), LocalDate.now())))
                .andExpect(jsonPath("$.code").value("action.ownerNotParticipant"));
        mvc.perform(get("/api/reunions/actions").with(as("teacher.demo")))
                .andExpect(jsonPath("$[?(@.id == '" + actionId + "')].overdue").value(true));
        mvc.perform(post("/api/reunions/actions/" + actionId + "/status").with(as("teacher.demo"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"IN_PROGRESS\",\"comment\":\"Plan prêt\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"));
        mvc.perform(multipart("/api/reunions/actions/" + actionId + "/comments")
                        .file(new MockMultipartFile("file", "plan.pdf", "application/pdf", new byte[] {3}))
                        .param("comment", "Premier jet").with(as("teacher.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kind").value("COMMENT"));
        mvc.perform(put("/api/reunions/actions/" + actionId).with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"description\":\"Rédiger le syllabus\",\"ownerUserId\":\"%s\",\"dueDate\":\"%s\",\"priority\":\"MEDIUM\",\"decisionId\":\"%s\"}"
                                .formatted(teacherUser, LocalDate.now().plusDays(10), decisionId)))
                .andExpect(jsonPath("$.overdue").value(false));
        // Carried over to the third meeting of the series, its history kept.
        mvc.perform(post("/api/reunions/actions/" + actionId + "/carry-over").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"meetingId\":\"%s\"}".formatted(laterId)))
                .andExpect(jsonPath("$.followUpMeetingId").value(laterId));
        mvc.perform(get("/api/reunions/meetings/" + laterId).with(as("teacher.demo")))
                .andExpect(jsonPath("$.carriedOver[0].id").value(actionId));
        String history = body(mvc.perform(get("/api/reunions/actions/" + actionId + "/history").with(as("teacher.demo"))));
        assertThat((List<String>) read(history, "$[*].kind"))
                .containsExactly("CREATED", "STATUS", "COMMENT", "DUE_DATE", "PRIORITY", "CARRIED_OVER");

        // Dashboard, governance, search by tag and keyword, exports.
        mvc.perform(get("/api/reunions/dashboard").with(as("teacher.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.upcoming.length()").value(3))
                .andExpect(jsonPath("$.myActions[0].id").value(actionId));
        mvc.perform(get("/api/reunions/governance?pendingSince=" + first.plusDays(1)).with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pendingDecisions[?(@.id == '" + decisionId + "')]").isNotEmpty())
                .andExpect(jsonPath("$.byType[?(@.label == 'ACA-01 · Réunion de département')].meetings").value(3));
        mvc.perform(get("/api/reunions/governance").with(as("teacher.demo"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/reunions/meetings?scope=all").with(as("teacher.demo"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/reunions/meetings?scope=mine&tagId=" + tagId).with(as("teacher.demo")))
                .andExpect(jsonPath("$[*].id").value(org.hamcrest.Matchers.contains(meetingId)));
        mvc.perform(get("/api/reunions/meetings?scope=all&q=laboratoire").with(as("superadmin")))
                .andExpect(jsonPath("$[*].id").value(org.hamcrest.Matchers.contains(meetingId)));
        String raa = body(mvc.perform(get("/api/reunions/exports/raa.csv?scope=all&tagId=" + tagId).with(as("superadmin")))
                .andExpect(status().isOk()));
        assertThat(raa).startsWith("﻿Tag RAA;").contains("Nouveau laboratoire IA").contains("Ouvrir un module IA");
        assertThat(body(mvc.perform(get("/api/reunions/exports/actions.csv?scope=all").with(as("superadmin")))))
                .contains("Rédiger le syllabus");
        assertThat(body(mvc.perform(get("/api/reunions/meetings/" + meetingId + "/minutes.doc").with(as("teacher.demo")))))
                .contains("Compte rendu").contains("Nouveau laboratoire IA").contains("Leila Haddad");

        // The teacher's calendar address works without signing in and holds the three meetings.
        String path = read(body(mvc.perform(get("/api/reunions/calendar/feed").with(as("teacher.demo")))), "$.path");
        String ics = mvc.perform(get(path)).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8);
        assertThat(ics).contains("BEGIN:VCALENDAR").contains("ACA-01 · Réunion du département");
        assertThat(ics.split("BEGIN:VEVENT")).hasSize(4);
        mvc.perform(get(path.replace(".ics", "x.ics"))).andExpect(status().isNotFound());

        // Cancelling the rest of the series.
        mvc.perform(post("/api/reunions/meetings/" + read(created, "$[1].id") + "/cancel").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"Vacances\",\"wholeSeries\":true}"))
                .andExpect(jsonPath("$.meeting.status").value("CANCELLED"));
        mvc.perform(get("/api/reunions/meetings/" + laterId).with(as("teacher.demo")))
                .andExpect(jsonPath("$.meeting.status").value("CANCELLED"))
                .andExpect(jsonPath("$.cancelReason").value("Vacances"));
    }

    @Test
    void confidentialMeetingIsHiddenFromOthersAndCalendarsImport() throws Exception {
        String typeId = typeId("GOV-01");
        String created = body(mvc.perform(post("/api/reunions/meetings").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(create(typeId, "COPIL restreint", LocalDate.now().plusDays(5),
                                "\"recurrence\":\"NONE\"").replace("\"confidential\": false", "\"confidential\": true")))
                .andExpect(status().isCreated()));
        String id = read(created, "$[0].id");
        mvc.perform(get("/api/reunions/meetings/" + id).with(as("teacher.demo"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/reunions/meetings/" + id + "/invite.ics").with(as("teacher.demo")))
                .andExpect(status().isForbidden());

        String ics = """
                BEGIN:VCALENDAR
                VERSION:2.0
                BEGIN:VEVENT
                UID:outlook-123@example.com
                SEQUENCE:0
                DTSTART:20270115T080000Z
                DTEND:20270115T093000Z
                SUMMARY:Point partenaires\\, Vermeg
                LOCATION:Siège Vermeg
                END:VEVENT
                END:VCALENDAR
                """;
        mvc.perform(multipart("/api/reunions/calendar/import")
                        .file(new MockMultipartFile("file", "agenda.ics", "text/calendar", ics.getBytes(StandardCharsets.UTF_8)))
                        .param("typeId", typeId("ACA-10")).with(as("superadmin")))
                .andExpect(jsonPath("$.created").value(1));
        // Imported again (same UID, newer sequence): updated, not duplicated.
        mvc.perform(multipart("/api/reunions/calendar/import")
                        .file(new MockMultipartFile("file", "agenda.ics", "text/calendar",
                                ics.replace("SEQUENCE:0", "SEQUENCE:1").replace("T080000Z", "T090000Z")
                                        .getBytes(StandardCharsets.UTF_8)))
                        .param("typeId", typeId("ACA-10")).with(as("superadmin")))
                .andExpect(jsonPath("$.created").value(0))
                .andExpect(jsonPath("$.updated").value(1));
        String found = body(mvc.perform(get("/api/reunions/meetings?scope=mine&q=Vermeg").with(as("superadmin"))));
        assertThat((List<String>) read(found, "$[*].title")).containsExactly("Point partenaires, Vermeg");
        // 09:00 UTC is 10:00 in Tunis.
        assertThat((List<String>) read(found, "$[*].startsAt")).containsExactly("10:00:00");
    }

    @Test
    void remindersAndRetention() throws Exception {
        String typeId = body(mvc.perform(post("/api/reunions/types").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"tst-01\",\"label\":\"Essai\",\"category\":\"OTHER\",\"retentionYears\":1,\"active\":true}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("TST-01")));
        String id = read(typeId, "$.id");
        String soon = body(mvc.perform(post("/api/reunions/meetings").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(create(id, "Bientôt", LocalDate.now().plusDays(1), "\"recurrence\":\"NONE\"")
                                .replace("\"startsAt\": \"09:00\"", "\"startsAt\": \"00:01\"")))
                .andExpect(status().isCreated()));
        String old = body(mvc.perform(post("/api/reunions/meetings").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(create(id, "Ancienne", LocalDate.now().minusYears(2), "\"recurrence\":\"NONE\"")))
                .andExpect(status().isCreated()));
        UUID establishment = UUID.fromString(read(body(mvc.perform(get("/api/me").with(as("superadmin")))),
                "$.establishmentId"));
        ReunionsReminders.Sent sent = TenantContext.callAs(establishment, reminders::sendDue);
        assertThat(sent.meetings()).isGreaterThanOrEqualTo(0);
        ReunionsReminders.Sent again = TenantContext.callAs(establishment, reminders::sendDue);
        assertThat(again.meetings()).isZero();

        mvc.perform(get("/api/reunions/retention").with(as("superadmin")))
                .andExpect(jsonPath("$.meetings[*].id").value(org.hamcrest.Matchers.hasItem((String) read(old, "$[0].id"))));
        mvc.perform(post("/api/reunions/retention/apply").with(as("superadmin")))
                .andExpect(jsonPath("$.count").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));
        mvc.perform(get("/api/reunions/meetings/" + read(old, "$[0].id")).with(as("superadmin")))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/reunions/meetings/" + read(soon, "$[0].id")).with(as("superadmin")))
                .andExpect(status().isOk());
        // A type in use cannot be deleted.
        mvc.perform(delete("/api/archive/MeetingType/" + id).with(as("superadmin")))
                .andExpect(status().isUnprocessableContent());
    }

    private String typeId(String code) throws Exception {
        return ((List<String>) read(body(mvc.perform(get("/api/reunions/types").with(as("superadmin")))),
                "$[?(@.code == '" + code + "')].id")).getFirst();
    }

    private static String create(String typeId, String title, LocalDate date, String repeat) {
        return """
                {"meeting": {"title": "%s", "typeId": "%s", "meetingDate": "%s", "startsAt": "09:00",
                  "endsAt": "10:00", "locationKind": "OFFICE", "locationDetail": "Bureau du directeur",
                  "confidential": false}, %s}
                """.formatted(title, typeId, date, repeat);
    }
}
