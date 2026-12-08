package tn.tekup.unitek.reunions.service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Writes and reads iCalendar (RFC 5545) text: the invitations sent by e-mail, the calendar feeds Google Calendar and
 * Outlook subscribe to, and the .ics files exported from them. Times are those of the establishment (Africa/Tunis).
 */
public final class Ics {

    public static final ZoneId ZONE = ZoneId.of("Africa/Tunis");

    private static final DateTimeFormatter UTC = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'");

    private Ics() {
    }

    /** One event of a calendar. method: REQUEST, CANCEL or PUBLISH (feeds). */
    public record Event(String uid, int sequence, LocalDate date, LocalTime start, LocalTime end, String summary,
            String description, String location, String url, boolean cancelled, String organizerName,
            String organizerEmail, List<String> attendeeEmails) {
    }

    public static String calendar(String method, List<Event> events) {
        StringBuilder out = new StringBuilder();
        line(out, "BEGIN:VCALENDAR");
        line(out, "VERSION:2.0");
        line(out, "PRODID:-//Educated//Reunions//FR");
        line(out, "CALSCALE:GREGORIAN");
        line(out, "METHOD:" + method);
        line(out, "X-WR-CALNAME:Réunions Educated");
        for (Event e : events) {
            line(out, "BEGIN:VEVENT");
            line(out, "UID:" + e.uid());
            line(out, "SEQUENCE:" + e.sequence());
            line(out, "DTSTAMP:" + UTC.format(Instant.now().atOffset(ZoneOffset.UTC)));
            line(out, "DTSTART:" + utc(e.date(), e.start()));
            line(out, "DTEND:" + utc(e.date(), e.end()));
            line(out, "SUMMARY:" + escape(e.summary()));
            if (e.description() != null && !e.description().isBlank()) {
                line(out, "DESCRIPTION:" + escape(e.description()));
            }
            if (e.location() != null && !e.location().isBlank()) {
                line(out, "LOCATION:" + escape(e.location()));
            }
            if (e.url() != null && !e.url().isBlank()) {
                line(out, "URL:" + e.url());
            }
            if (e.organizerEmail() != null) {
                line(out, "ORGANIZER;CN=" + param(e.organizerName()) + ":mailto:" + e.organizerEmail());
            }
            for (String email : e.attendeeEmails()) {
                line(out, "ATTENDEE;ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:" + email);
            }
            line(out, "STATUS:" + (e.cancelled() ? "CANCELLED" : "CONFIRMED"));
            line(out, "END:VEVENT");
        }
        line(out, "END:VCALENDAR");
        return out.toString();
    }

    private static String utc(LocalDate date, LocalTime time) {
        return UTC.format(LocalDateTime.of(date, time).atZone(ZONE).withZoneSameInstant(ZoneOffset.UTC));
    }

    /** Lines are folded at 75 octets (here characters) and end with CRLF. */
    private static void line(StringBuilder out, String text) {
        while (text.length() > 74) {
            out.append(text, 0, 74).append("\r\n ");
            text = text.substring(74);
        }
        out.append(text).append("\r\n");
    }

    static String escape(String text) {
        return text == null ? "" : text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,")
                .replace("\r\n", "\\n").replace("\n", "\\n");
    }

    private static String param(String text) {
        return "\"" + (text == null ? "" : text.replace("\"", "'")) + "\"";
    }

    /** An event read from an .ics file (Google Calendar or Outlook export). */
    public record Imported(String uid, int sequence, LocalDate date, LocalTime start, LocalTime end, String summary,
            String description, String location, String url, boolean cancelled) {
    }

    /** Reads the events of an iCalendar text; an event without start is skipped. */
    public static List<Imported> read(String text) {
        List<Imported> events = new ArrayList<>();
        // Unfold: a line starting with a space or a tab continues the previous one.
        String unfolded = text.replace("\r\n", "\n").replace("\n ", "").replace("\n\t", "");
        Map<String, String> current = null;
        for (String raw : unfolded.split("\n")) {
            String line = raw.trim();
            if (line.equals("BEGIN:VEVENT")) {
                current = new LinkedHashMap<>();
            } else if (line.equals("END:VEVENT") && current != null) {
                Imported event = toEvent(current);
                if (event != null) {
                    events.add(event);
                }
                current = null;
            } else if (current != null && line.contains(":")) {
                String name = line.substring(0, line.indexOf(':'));
                String value = line.substring(line.indexOf(':') + 1);
                String key = name.contains(";") ? name.substring(0, name.indexOf(';')) : name;
                current.putIfAbsent(key.toUpperCase(), name.toUpperCase().contains("TZID=") || name.contains("VALUE=DATE")
                        ? name.substring(key.length()) + "|" + value : value);
            }
        }
        return events;
    }

    private static Imported toEvent(Map<String, String> fields) {
        LocalDateTime start = dateTime(fields.get("DTSTART"));
        if (start == null || fields.get("UID") == null) {
            return null;
        }
        LocalDateTime end = dateTime(fields.get("DTEND"));
        if (end == null || !end.toLocalDate().equals(start.toLocalDate()) || !end.isAfter(start)) {
            end = start.plusHours(1);
        }
        int sequence = 0;
        try {
            sequence = Integer.parseInt(fields.getOrDefault("SEQUENCE", "0").trim());
        } catch (NumberFormatException ignored) {
            // no sequence: 0
        }
        return new Imported(fields.get("UID").trim(), sequence, start.toLocalDate(), start.toLocalTime(),
                end.toLocalTime(), unescape(fields.getOrDefault("SUMMARY", "Réunion")),
                unescape(fields.get("DESCRIPTION")), unescape(fields.get("LOCATION")), fields.get("URL"),
                "CANCELLED".equalsIgnoreCase(fields.getOrDefault("STATUS", "")));
    }

    /** "20270115T090000Z" (UTC), ";TZID=Europe/Paris|20270115T090000" (that zone), or a floating local time. */
    static LocalDateTime dateTime(String value) {
        if (value == null) {
            return null;
        }
        ZoneId zone = ZONE;
        String v = value;
        if (v.contains("|")) {
            String params = v.substring(0, v.indexOf('|'));
            v = v.substring(v.indexOf('|') + 1);
            int tz = params.indexOf("TZID=");
            if (tz >= 0) {
                String id = params.substring(tz + 5).split(";")[0].replace("\"", "");
                try {
                    zone = ZoneId.of(id);
                } catch (RuntimeException e) {
                    zone = ZONE;
                }
            }
        }
        v = v.trim();
        try {
            if (v.length() == 8) {
                return LocalDate.parse(v, DateTimeFormatter.BASIC_ISO_DATE).atTime(9, 0);
            }
            if (v.endsWith("Z")) {
                return LocalDateTime.parse(v, UTC).atOffset(ZoneOffset.UTC).atZoneSameInstant(ZONE).toLocalDateTime();
            }
            LocalDateTime local = LocalDateTime.parse(v, DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss"));
            return local.atZone(zone).withZoneSameInstant(ZONE).toLocalDateTime();
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static String unescape(String text) {
        return text == null ? null : text.replace("\\n", "\n").replace("\\N", "\n").replace("\\,", ",")
                .replace("\\;", ";").replace("\\\\", "\\");
    }
}
