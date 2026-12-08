package tn.tekup.unitek.reunions.web;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;
import tn.tekup.unitek.reunions.domain.Decision;
import tn.tekup.unitek.reunions.domain.DecisionRepository;
import tn.tekup.unitek.reunions.domain.Meeting;
import tn.tekup.unitek.reunions.domain.MeetingAction;
import tn.tekup.unitek.reunions.domain.MeetingActionRepository;
import tn.tekup.unitek.reunions.domain.MeetingMinutes;
import tn.tekup.unitek.reunions.domain.MinutesEntry;
import tn.tekup.unitek.reunions.domain.MinutesEntryRepository;
import tn.tekup.unitek.reunions.service.MeetingQueries;
import tn.tekup.unitek.reunions.web.ReunionsViews.MeetingDetail;
import tn.tekup.unitek.reunions.web.ReunionsViews.MeetingRow;
import tn.tekup.unitek.reunions.web.ReunionsViews.Names;

/**
 * The exports: CSV files Excel opens directly (UTF-8 with BOM, « ; » between columns) for the meetings, decisions,
 * actions and the RAA (everything tagged, by tag and project), and the minutes as a Word document. The PDF of the
 * minutes is printed from its page in the browser. Columns are described in docs/reunions.md.
 */
@Component
class ReunionsExports {

    private final MinutesEntryRepository entries;
    private final DecisionRepository decisions;
    private final MeetingActionRepository actions;
    private final MeetingQueries queries;

    ReunionsExports(MinutesEntryRepository entries, DecisionRepository decisions, MeetingActionRepository actions,
            MeetingQueries queries) {
        this.entries = entries;
        this.decisions = decisions;
        this.actions = actions;
        this.queries = queries;
    }

    ResponseEntity<byte[]> meetings(List<MeetingRow> rows) {
        List<List<String>> lines = new ArrayList<>();
        lines.add(List.of("N°", "Date", "Début", "Fin", "Titre", "Code type", "Type", "Catégorie", "Département",
                "Projet structurel", "Organisateur", "Rédacteur", "Lieu", "Statut", "Compte rendu", "Invités",
                "Confirmés", "Refus / indisponibles", "Présents", "Confidentielle"));
        for (MeetingRow r : rows) {
            lines.add(List.of(text(r.recordNumber()), text(r.meetingDate()), text(r.startsAt()), text(r.endsAt()),
                    r.title(), r.typeCode(), r.typeLabel(), ReunionsViews.label(r.category()), text(r.departmentName()),
                    text(r.projectName()), text(r.organizerName()), text(r.writerName()), text(r.location()),
                    ReunionsViews.label(r.status()), r.minutesStatus() == null ? "Non commencé"
                            : ReunionsViews.label(r.minutesStatus()), text(r.participants()), text(r.accepted()),
                    text(r.declined()), text(r.present()), r.confidential() ? "Oui" : "Non"));
        }
        return csv("reunions.csv", lines);
    }

    ResponseEntity<byte[]> decisions(List<ReunionsViews.DecisionDto> list) {
        List<List<String>> lines = new ArrayList<>();
        lines.add(List.of("Réunion", "Date de la réunion", "Décision", "Date de la décision", "Statut",
                "En attente depuis (jours)", "Projet structurel", "Tags RAA"));
        for (ReunionsViews.DecisionDto d : list) {
            lines.add(List.of(d.meetingTitle(), text(d.meetingDate()), d.text(), text(d.decidedOn()),
                    ReunionsViews.label(d.status()), d.pendingDays() > 0 ? text(d.pendingDays()) : "",
                    text(d.projectName()), String.join(", ", d.tags())));
        }
        return csv("decisions.csv", lines);
    }

    ResponseEntity<byte[]> actions(List<ReunionsViews.ActionDto> list) {
        List<List<String>> lines = new ArrayList<>();
        lines.add(List.of("Réunion", "Date de la réunion", "Action", "Décision", "Responsable", "Échéance",
                "Priorité", "Statut", "En retard", "Âge (jours)", "Reportée à", "Projet structurel", "Tags RAA",
                "Créée le", "Terminée le"));
        for (ReunionsViews.ActionDto a : list) {
            lines.add(List.of(a.meetingTitle(), text(a.meetingDate()), a.description(), text(a.decisionText()),
                    text(a.ownerName()), text(a.dueDate()), ReunionsViews.label(a.priority()),
                    ReunionsViews.label(a.status()), a.overdue() ? "Oui" : "Non", text(a.ageDays()),
                    a.followUpTitle() == null ? "" : a.followUpTitle() + " (" + a.followUpDate() + ")",
                    text(a.projectName()), String.join(", ", a.tags()), text(a.createdAt()),
                    text(a.completedAt())));
        }
        return csv("actions.csv", lines);
    }

    /**
     * Everything tagged for the annual activity report in the given meetings: lines of minutes, decisions and
     * actions, one line per tag (only the given tag when one is chosen).
     */
    ResponseEntity<byte[]> raa(List<Meeting> meetings, UUID tagId, Names names) {
        List<List<String>> lines = new ArrayList<>();
        lines.add(List.of("Tag RAA", "Élément", "Nature", "Texte", "Statut", "Réunion", "Type", "Date",
                "Département", "Projet structurel", "Année universitaire (id)"));
        if (!meetings.isEmpty()) {
            List<UUID> ids = meetings.stream().map(Meeting::getId).toList();
            Map<UUID, MeetingMinutes> minutes = queries.minutesOf(meetings);
            for (Meeting m : meetings) {
                MeetingMinutes mm = minutes.get(m.getId());
                if (mm == null) {
                    continue;
                }
                for (MinutesEntry e : entries.findAllByMinutes_IdOrderByPosition(mm.getId())) {
                    for (UUID tag : e.getTagIds()) {
                        if (tagId == null || tagId.equals(tag)) {
                            lines.add(raaLine(names, tag, "Compte rendu", ReunionsViews.label(e.getKind()),
                                    e.getText(), ReunionsViews.label(mm.getStatus()), m, m.getProject() == null ? null
                                            : m.getProject().getCode() + " · " + m.getProject().getName()));
                        }
                    }
                }
            }
            for (Decision d : decisions.findAllByMeeting_IdIn(ids)) {
                for (UUID tag : d.getTagIds()) {
                    if (tagId == null || tagId.equals(tag)) {
                        lines.add(raaLine(names, tag, "Décision", "Décision du " + d.getDecidedOn(), d.getText(),
                                ReunionsViews.label(d.getStatus()), d.getMeeting(), d.getProject() == null ? null
                                        : d.getProject().getCode() + " · " + d.getProject().getName()));
                    }
                }
            }
            for (MeetingAction a : actions.findAllByMeeting_IdIn(ids)) {
                for (UUID tag : a.getTagIds()) {
                    if (tagId == null || tagId.equals(tag)) {
                        lines.add(raaLine(names, tag, "Action", "Échéance " + a.getDueDate() + ", "
                                + names.person(a.getOwnerUserId()), a.getDescription(),
                                ReunionsViews.label(a.getStatus()), a.getMeeting(), a.getProject() == null ? null
                                        : a.getProject().getCode() + " · " + a.getProject().getName()));
                    }
                }
            }
        }
        return csv("raa.csv", lines);
    }

    private static List<String> raaLine(Names names, UUID tag, String element, String nature, String text,
            String status, Meeting m, String project) {
        return List.of(names.tags(List.of(tag)).getFirst(), element, nature, text, status, m.getTitle(),
                m.getType().getCode(), text(m.getMeetingDate()), text(names.department(m.getDepartmentId())),
                text(project), text(m.getAcademicYearId()));
    }

    /** The minutes as a Word document (HTML Word opens), with the meeting, its participants and decisions. */
    ResponseEntity<byte[]> minutesDoc(MeetingDetail d) {
        MeetingRow m = d.meeting();
        StringBuilder html = new StringBuilder();
        html.append("<html xmlns:o='urn:schemas-microsoft-com:office:office' "
                + "xmlns:w='urn:schemas-microsoft-com:office:word'><head><meta charset='utf-8'>"
                + "<title>Compte rendu</title><style>body{font-family:Calibri,Arial;font-size:11pt}"
                + "h1{font-size:16pt}h2{font-size:13pt;margin-top:16pt}td,th{border:1px solid #999;padding:4px}"
                + "table{border-collapse:collapse;width:100%}</style></head><body>");
        html.append("<h1>Compte rendu – ").append(esc(m.title())).append("</h1>");
        html.append("<p><b>").append(esc(m.typeCode() + " · " + m.typeLabel())).append("</b><br>")
                .append(esc(m.meetingDate() + ", " + m.startsAt() + " – " + m.endsAt())).append("<br>")
                .append("Lieu : ").append(esc(m.location())).append("<br>")
                .append("Organisateur : ").append(esc(m.organizerName())).append("<br>");
        if (d.minutes() != null) {
            html.append("Rédacteur : ").append(esc(d.minutes().writerName())).append("<br>")
                    .append("Statut : ").append(ReunionsViews.label(d.minutes().status())).append(" (version ")
                    .append(d.minutes().versionNumber()).append(")");
        }
        html.append("</p>");
        if (d.purpose() != null) {
            html.append("<h2>Objet</h2><p>").append(esc(d.purpose())).append("</p>");
        }
        html.append("<h2>Participants</h2><table><tr><th>Nom</th><th>Rôle</th><th>Réponse</th><th>Présence</th></tr>");
        for (ReunionsViews.ParticipantDto p : d.participants()) {
            html.append("<tr><td>").append(esc(p.name())).append("</td><td>")
                    .append(p.required() ? "Obligatoire" : "Facultatif").append("</td><td>")
                    .append(ReunionsViews.label(p.response())).append("</td><td>")
                    .append(p.attendance() == null ? "" : ReunionsViews.label(p.attendance())
                            + (p.absenceReason() == null ? "" : " – " + esc(p.absenceReason())))
                    .append("</td></tr>");
        }
        html.append("</table>");
        if (!d.agenda().isEmpty()) {
            html.append("<h2>Ordre du jour</h2><ol>");
            d.agenda().forEach(a -> html.append("<li>").append(esc(a.title()))
                    .append(a.presenterName() == null ? "" : " (" + esc(a.presenterName()) + ")").append("</li>"));
            html.append("</ol>");
        }
        if (d.minutes() != null) {
            if (d.minutes().summary() != null) {
                html.append("<h2>Synthèse</h2><p>").append(esc(d.minutes().summary())).append("</p>");
            }
            html.append("<h2>Déroulement</h2><table><tr><th>Nature</th><th>Point</th><th>Contenu</th><th>Tags RAA</th></tr>");
            for (ReunionsViews.EntryDto e : d.minutes().entries()) {
                String item = d.agenda().stream().filter(a -> a.id().equals(e.agendaItemId())).map(a -> a.title())
                        .findFirst().orElse("");
                html.append("<tr><td>").append(ReunionsViews.label(e.kind())).append("</td><td>").append(esc(item))
                        .append("</td><td>").append(esc(e.text())).append("</td><td>")
                        .append(esc(String.join(", ", e.tags()))).append("</td></tr>");
            }
            html.append("</table>");
        }
        if (!d.decisions().isEmpty()) {
            html.append("<h2>Décisions</h2><table><tr><th>Décision</th><th>Date</th><th>Statut</th><th>Tags RAA</th></tr>");
            for (ReunionsViews.DecisionDto x : d.decisions()) {
                html.append("<tr><td>").append(esc(x.text())).append("</td><td>").append(x.decidedOn())
                        .append("</td><td>").append(ReunionsViews.label(x.status())).append("</td><td>")
                        .append(esc(String.join(", ", x.tags()))).append("</td></tr>");
            }
            html.append("</table>");
        }
        if (!d.actions().isEmpty()) {
            html.append("<h2>Actions</h2><table><tr><th>Action</th><th>Responsable</th><th>Échéance</th>"
                    + "<th>Priorité</th><th>Statut</th></tr>");
            for (ReunionsViews.ActionDto a : d.actions()) {
                html.append("<tr><td>").append(esc(a.description())).append("</td><td>").append(esc(a.ownerName()))
                        .append("</td><td>").append(a.dueDate()).append("</td><td>")
                        .append(ReunionsViews.label(a.priority())).append("</td><td>")
                        .append(ReunionsViews.label(a.status())).append("</td></tr>");
            }
            html.append("</table>");
        }
        html.append("</body></html>");
        String name = "compte-rendu-" + m.meetingDate() + ".doc";
        return file(name, MediaType.parseMediaType("application/msword"),
                html.toString().getBytes(StandardCharsets.UTF_8));
    }

    static ResponseEntity<byte[]> csv(String name, List<List<String>> lines) {
        StringBuilder out = new StringBuilder("﻿");
        for (List<String> line : lines) {
            out.append(String.join(";", line.stream().map(ReunionsExports::cell).toList())).append("\r\n");
        }
        return file(name, MediaType.parseMediaType("text/csv; charset=UTF-8"),
                out.toString().getBytes(StandardCharsets.UTF_8));
    }

    static ResponseEntity<byte[]> file(String name, MediaType type, byte[] content) {
        return ResponseEntity.ok().contentType(type)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename(name, StandardCharsets.UTF_8).build().toString())
                .body(content);
    }

    private static String cell(String value) {
        String v = value == null ? "" : value;
        if (v.contains(";") || v.contains("\"") || v.contains("\n") || v.contains("\r")) {
            return "\"" + v.replace("\"", "\"\"") + "\"";
        }
        return v;
    }

    private static String text(Object value) {
        return value == null ? "" : value.toString();
    }

    private static String esc(String text) {
        return text == null ? "" : HtmlUtils.htmlEscape(text).replace("\n", "<br>");
    }
}
