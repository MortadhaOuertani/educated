package tn.tekup.unitek;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import tn.tekup.unitek.support.IntegrationTest;

/** A student with a portal open receives the teacher's message and its notification without reloading. */
class LiveUpdatesIntegrationTest extends IntegrationTest {

    @Test
    void discussionMessagesAndNotificationsArriveOnTheLiveConnection() throws Exception {
        String studentUserId = signIn("student.demo");
        signIn("teacher.demo");

        MvcResult live = mvc.perform(get("/api/me/live").with(as("student.demo")).accept(MediaType.TEXT_EVENT_STREAM))
                .andExpect(request().asyncStarted())
                .andReturn();

        String conversation = read(body(mvc.perform(post("/api/me/conversations").with(as("teacher.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"userId\": \"" + studentUserId + "\"}"))
                .andExpect(status().isOk())), "$.id");
        mvc.perform(post("/api/me/conversations/" + conversation + "/messages").with(as("teacher.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"content\": \"Rendez-vous demain à 10h\"}"))
                .andExpect(status().isCreated());

        String stream = live.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(stream).contains("event:ready");
        assertThat(stream).contains("event:chat").contains(conversation).contains("Rendez-vous demain à 10h");
        assertThat(stream).contains("event:notification").contains("Nouveau message");
    }

    @Test
    void staffAreToldLiveWhenATeacherSendsAMakeUpRequest() throws Exception {
        signIn("superadmin");
        signIn("teacher.demo");
        MvcResult live = mvc.perform(get("/api/me/live").with(as("superadmin")).accept(MediaType.TEXT_EVENT_STREAM))
                .andExpect(request().asyncStarted())
                .andReturn();

        String assignmentId = read(body(mvc.perform(get("/api/teacher/assignments").with(as("teacher.demo")))),
                "$[0].id");
        mvc.perform(post("/api/teacher/make-up-requests").with(as("teacher.demo"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"teachingAssignmentId": "%s", "originalOccurrenceId": "%s",
                                 "requestedDate": "2026-12-05", "startTime": "10:30", "endTime": "12:00"}
                                """.formatted(assignmentId, UUID.randomUUID())))
                .andExpect(status().isCreated());

        String stream = live.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(stream).contains("event:work").contains("MakeUpRequest").contains("Nouvelle demande de rattrapage");
    }

    @Test
    void theLiveConnectionNeedsASignedInUser() throws Exception {
        mvc.perform(get("/api/me/live").accept(MediaType.TEXT_EVENT_STREAM))
                .andExpect(status().isUnauthorized());
    }
}
