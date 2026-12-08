package tn.tekup.unitek.reunions.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.reunions.service.MeetingCalendarService;
import tn.tekup.unitek.shared.tenant.TenantContext;

/**
 * The calendar addresses Google Calendar, Outlook and Teams read without signing in: the secret token in the address
 * is the key. An unknown token answers 404.
 */
@Tag(name = "Réunions - calendar feed", description = "iCalendar feed of a user's meetings")
@RestController
@RequestMapping("/api/public/reunions/calendar")
class PublicCalendarController {

    private final MeetingCalendarService calendar;

    PublicCalendarController(MeetingCalendarService calendar) {
        this.calendar = calendar;
    }

    @GetMapping("/{establishmentId}/{token}.ics")
    ResponseEntity<byte[]> feed(@PathVariable UUID establishmentId, @PathVariable String token) {
        return TenantContext.callAs(establishmentId, () -> calendar.feed(token)
                .map(ics -> ResponseEntity.ok().contentType(MediaType.parseMediaType("text/calendar; charset=UTF-8"))
                        .body(ics.getBytes(StandardCharsets.UTF_8)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build()));
    }
}
