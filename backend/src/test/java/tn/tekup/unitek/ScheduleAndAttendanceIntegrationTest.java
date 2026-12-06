package tn.tekup.unitek;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tn.tekup.unitek.support.IntegrationTest;

class ScheduleAndAttendanceIntegrationTest extends IntegrationTest {

    @Test
    void demoTimetableCreatesSessionsAndSlotsCannotClash() throws Exception {
        mvc.perform(get("/api/teacher/sessions?from=2026-11-16&to=2026-11-22").with(as("teacher.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].roomCode").value("B-213"));
        mvc.perform(get("/api/student/timetable?from=2026-11-16&to=2026-11-16").with(as("student.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].subjectCode").value("GL-ARCHI"))
                .andExpect(jsonPath("$[0].startTime").value("08:45:00"));

        String periodId = ((java.util.List<String>) read(body(mvc.perform(get("/api/parametrage/academic-years").with(as("superadmin")))),
                "$[?(@.current == true)].periods[0].id")).getFirst();
        String timetable = body(mvc.perform(post("/api/emploidutemps/timetables").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"schoolClassId": "%s", "academicPeriodId": "%s"}
                                """.formatted(demoClassId(), periodId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.versionNumber").value(2)));
        String timetableId = read(timetable, "$.id");
        String assignmentId = read(body(mvc.perform(get("/api/teacher/assignments").with(as("teacher.demo")))),
                "$[0].id");
        String slot = """
                {"teachingAssignmentId": "%s", "dayOfWeek": "TUESDAY", "timeSlotCode": "S2"}
                """.formatted(assignmentId);
        mvc.perform(post("/api/emploidutemps/timetables/" + timetableId + "/slots").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(slot))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.startTime").value("10:30:00"));
        mvc.perform(post("/api/emploidutemps/timetables/" + timetableId + "/slots").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(slot))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("slot.conflict"));

        String sessionId = read(body(mvc.perform(get("/api/teacher/sessions?from=2026-12-02&to=2026-12-02")
                .with(as("teacher.demo")))), "$[0].id");
        mvc.perform(post("/api/emploidutemps/sessions/" + sessionId + "/cancel").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\": \"Grève\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
        mvc.perform(post("/api/emploidutemps/sessions/" + sessionId + "/cancel").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\": \"Grève\"}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("session.notScheduled"));
    }

    @Test
    void aDraftHasItsOwnNameAndCalendarAndTakesFreeTimes() throws Exception {
        String year = body(mvc.perform(get("/api/parametrage/academic-years").with(as("superadmin"))));
        String periodId = read(year, "$[0].periods[1].id");
        String start = read(year, "$[0].periods[1].startDate");
        java.time.LocalDate from = java.time.LocalDate.parse(start).plusWeeks(1);
        String timetable = body(mvc.perform(post("/api/emploidutemps/timetables").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"schoolClassId": "%s", "academicPeriodId": "%s", "name": "Emploi Tekup",
                                 "validFrom": "%s", "validTo": "%s"}
                                """.formatted(demoClassId(), periodId, from, from.plusWeeks(8))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Emploi Tekup"))
                .andExpect(jsonPath("$.validFrom").value(from.toString())));
        String url = "/api/emploidutemps/timetables/" + read(timetable, "$.id");

        mvc.perform(put(url).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON).content("""
                        {"name": "Emploi S2", "validFrom": "%s", "validTo": "%s"}
                        """.formatted(from, from.plusWeeks(4))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Emploi S2"))
                .andExpect(jsonPath("$.validTo").value(from.plusWeeks(4).toString()));
        mvc.perform(put(url).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON).content("""
                        {"validFrom": "%s"}
                        """.formatted(java.time.LocalDate.parse(start).minusDays(1))))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("timetable.datesOutsidePeriod"));

        String assignmentId = read(body(mvc.perform(get("/api/teacher/assignments").with(as("teacher.demo")))),
                "$[0].id");
        String saturday = """
                {"teachingAssignmentId": "%s", "dayOfWeek": "SATURDAY", "startTime": "09:00",
                 "endTime": "11:30", "weeks": %s}
                """;
        String slotId = read(body(mvc.perform(post(url + "/slots").with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content(saturday.formatted(assignmentId, "[2]")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.endTime").value("11:30:00"))
                .andExpect(jsonPath("$.weeks[0]").value(2))), "$.id");
        // Same time on other weeks: allowed; on a shared week: the class is already busy.
        mvc.perform(post(url + "/slots").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content(saturday.formatted(assignmentId, "[3, 5]")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.weeks.length()").value(2));
        mvc.perform(post(url + "/slots").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content(saturday.formatted(assignmentId, "[5, 6]")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("slot.conflict"));

        // One session published on its own: its date is created once, the draft stays a draft, and it can no
        // longer be removed from the draft; publishing the whole draft does not create it twice.
        String sessionsOfSlot = "/api/emploidutemps/sessions?schoolClassId=%s&from=%s&to=%s"
                .formatted(demoClassId(), from, from.plusDays(20));
        mvc.perform(post(url + "/slots/" + slotId + "/publish").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sessions").value(1));
        mvc.perform(get(url).with(as("superadmin"))).andExpect(jsonPath("$.status").value("DRAFT"));
        mvc.perform(post(url + "/slots/" + slotId + "/publish").with(as("superadmin")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("slot.nothingToPublish"));
        mvc.perform(delete(url + "/slots/" + slotId).with(as("superadmin")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("slot.published"));
        mvc.perform(get(sessionsOfSlot).with(as("superadmin")))
                .andExpect(jsonPath("$[?(@.slotId == '%s')]".formatted(slotId)).value(org.hamcrest.Matchers.hasSize(1)));
        mvc.perform(post(url + "/publish").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk());
        mvc.perform(get(sessionsOfSlot).with(as("superadmin")))
                .andExpect(jsonPath("$[?(@.slotId == '%s')]".formatted(slotId)).value(org.hamcrest.Matchers.hasSize(1)));

        // Unpublished: back to draft without its coming sessions; publishing it again creates them anew, once.
        String timetableId = url.substring(url.lastIndexOf('/') + 1);
        for (int expected : new int[] {204, 422}) {
            mvc.perform(put("/api/states/Timetable/" + timetableId).with(as("superadmin"))
                    .contentType(MediaType.APPLICATION_JSON).content("{\"action\": \"UNPUBLISH\"}"))
                    .andExpect(status().is(expected));
        }
        mvc.perform(get(url).with(as("superadmin"))).andExpect(jsonPath("$.status").value("DRAFT"));
        mvc.perform(get(sessionsOfSlot).with(as("superadmin")))
                .andExpect(jsonPath("$[?(@.slotId == '%s')]".formatted(slotId)).value(org.hamcrest.Matchers.hasSize(0)));
        mvc.perform(post(url + "/publish").with(as("superadmin")).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk());
        mvc.perform(get(sessionsOfSlot).with(as("superadmin")))
                .andExpect(jsonPath("$[?(@.slotId == '%s')]".formatted(slotId)).value(org.hamcrest.Matchers.hasSize(1)));

        mvc.perform(get("/api/emploidutemps/sessions?from=2026-11-16&to=2026-11-22").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(org.hamcrest.Matchers.greaterThan(0)));
        mvc.perform(get("/api/emploidutemps/sessions?from=2026-01-01&to=2026-06-01").with(as("superadmin")))
                .andExpect(status().isUnprocessableContent());

        // A published timetable that ran: the ordinary delete refuses it; only the super admin deletes it with all
        // its sessions.
        mvc.perform(delete("/api/archive/Timetable/" + timetableId).with(as("superadmin")))
                .andExpect(jsonPath("$.code").value("timetable.notDeletable"));
        mvc.perform(post(url + "/delete-everything").with(as("scolarite.agent"))).andExpect(status().isForbidden());
        mvc.perform(post(url + "/delete-everything").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sessions").value(org.hamcrest.Matchers.greaterThan(0)));
        mvc.perform(get(url).with(as("superadmin"))).andExpect(status().isNotFound());
        mvc.perform(get(sessionsOfSlot).with(as("superadmin")))
                .andExpect(jsonPath("$[?(@.slotId == '%s')]".formatted(slotId)).value(org.hamcrest.Matchers.hasSize(0)));
    }

    @Test
    void teacherTakesTheCallAndTheStudentJustifiesTheAbsence() throws Exception {
        String sessionId = read(body(mvc.perform(get("/api/teacher/sessions?from=2026-11-16&to=2026-11-16")
                .with(as("teacher.demo")))), "$[0].id");
        String studentId = read(body(mvc.perform(get("/api/student/profile").with(as("student.demo")))),
                "$.student.id");
        String call = "/api/teacher/sessions/" + sessionId + "/attendance";

        mvc.perform(get(call).with(as("teacher.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DRAFT"));
        mvc.perform(put(call).with(as("teacher.demo")).contentType(MediaType.APPLICATION_JSON).content("""
                        {"records": [{"studentId": "%s", "status": "ABSENT"}]}
                        """.formatted(studentId)))
                .andExpect(status().isOk());
        mvc.perform(post(call + "/confirm").with(as("teacher.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.editable").value(true));
        mvc.perform(get("/api/teacher/call-states?from=2026-11-16&to=2026-11-16").with(as("teacher.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.sessionId == '" + sessionId + "')].state").value(hasItem("DONE")));
        mvc.perform(post(call + "/confirm").with(as("teacher.demo")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("attendance.alreadyConfirmed"));

        String futureId = read(body(mvc.perform(get("/api/teacher/sessions?from=2027-01-11&to=2027-01-11")
                .with(as("teacher.demo")))), "$[0].id");
        mvc.perform(get("/api/teacher/sessions/" + futureId + "/attendance").with(as("teacher.demo")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("attendance.future"));

        mvc.perform(get("/api/student/absences").with(as("student.demo")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.absences[0].status").value("ABSENT"))
                .andExpect(jsonPath("$.absences[0].justified").value(false))
                .andExpect(jsonPath("$.statistics[0].level").value("CRITICAL"));
        // The students' list: one unjustified absence out of the calls recorded, so the rate is below 100 %.
        String rates = body(mvc.perform(get("/api/assiduite/attendance-rates").param("academicYearId", currentYearId())
                .with(as("superadmin"))).andExpect(status().isOk()));
        List<Number> rate = com.jayway.jsonpath.JsonPath.read(rates, "$[?(@.studentId == '" + studentId + "')].rate");
        assertThat(rate).hasSize(1);
        assertThat(rate.getFirst().doubleValue()).isLessThan(100.0);

        String request = body(mvc.perform(multipart("/api/student/absence-requests").with(as("student.demo"))
                        .param("fromDateTime", "2026-11-16T08:00:00").param("toDateTime", "2026-11-16T12:00:00")
                        .param("reason", "Certificat médical"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING")));
        mvc.perform(patch("/api/assiduite/absence-requests/" + read(request, "$.id")).with(as("superadmin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"APPROVED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));
        mvc.perform(get("/api/student/absences").with(as("student.demo")))
                .andExpect(jsonPath("$.absences[0].justified").value(true))
                .andExpect(jsonPath("$.statistics[0].level").value("OK"));

        String teacherId = read(body(mvc.perform(get("/api/teacher/profile").with(as("teacher.demo")))), "$.id");
        String hours = body(mvc.perform(get("/api/assiduite/teacher-hours?teacherId=" + teacherId
                        + "&from=2026-11-16&to=2026-11-16").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].hours").value(1.5))
                .andExpect(jsonPath("$[0].validated").value(false)));
        String hoursId = read(hours, "$[0].id");
        mvc.perform(post("/api/assiduite/teacher-hours/" + hoursId + "/validate").with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.validated").value(true));
        mvc.perform(post("/api/assiduite/teacher-hours/" + hoursId + "/validate").with(as("superadmin")))
                .andExpect(status().isUnprocessableContent());
    }

    @Test
    void timeSlotsCanBeCreatedChangedAndDeleted() throws Exception {
        String slots = "/api/emploidutemps/time-slots";
        mvc.perform(get(slots).with(as("superadmin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(6))
                .andExpect(jsonPath("$[0].code").value("S1"))
                .andExpect(jsonPath("$[0].startTime").value("08:45:00"))
                .andExpect(jsonPath("$[0].type").value("DAY"))
                .andExpect(jsonPath("$[4].code").value("S5"))
                .andExpect(jsonPath("$[4].startTime").value("18:00:00"))
                .andExpect(jsonPath("$[4].type").value("EVENING"))
                .andExpect(jsonPath("$[5].endTime").value("21:15:00"));

        String created = body(mvc.perform(post(slots).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\": \"S7\", \"startTime\": \"21:30\", \"endTime\": \"23:00\", \"type\": \"EVENING\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.orderIndex").value(7)));
        String id = read(created, "$.id");
        mvc.perform(post(slots).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\": \"S7\", \"startTime\": \"08:00\", \"endTime\": \"09:00\", \"type\": \"DAY\"}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("timeSlot.duplicate"));
        mvc.perform(put(slots + "/" + id).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\": \"S7\", \"startTime\": \"21:30\", \"endTime\": \"21:00\", \"type\": \"EVENING\"}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("timeSlot.time"));
        mvc.perform(put(slots + "/" + id).with(as("superadmin")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\": \"S7\", \"startTime\": \"07:00\", \"endTime\": \"08:30\", \"type\": \"DAY\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("DAY"))
                .andExpect(jsonPath("$.orderIndex").value(7));
        mvc.perform(delete(slots + "/" + id).with(as("student.demo"))).andExpect(status().isForbidden());
        mvc.perform(delete(slots + "/" + id).with(as("superadmin"))).andExpect(status().isNoContent());

        String s1 = read(body(mvc.perform(get(slots).with(as("superadmin")))), "$[0].id");
        mvc.perform(delete(slots + "/" + s1).with(as("superadmin")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("timeSlot.used"));
    }

    @Test
    void studentsCannotTakeCallsAndStaffNeedRights() throws Exception {
        String sessionId = read(body(mvc.perform(get("/api/teacher/sessions?from=2026-11-18&to=2026-11-18")
                .with(as("teacher.demo")))), "$[0].id");
        mvc.perform(get("/api/teacher/sessions/" + sessionId + "/attendance").with(as("student.demo")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/emploidutemps/timetables?schoolClassId=" + demoClassId()).with(as("teacher.demo")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/assiduite/absence-requests").with(as("scolarite.agent")))
                .andExpect(status().isOk());
    }
}
