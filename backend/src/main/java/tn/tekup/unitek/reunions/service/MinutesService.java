package tn.tekup.unitek.reunions.service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.communication.api.MeetingNotices;
import tn.tekup.unitek.communication.api.MeetingPeople;
import tn.tekup.unitek.reunions.domain.AgendaItemRepository;
import tn.tekup.unitek.reunions.domain.EntryKind;
import tn.tekup.unitek.reunions.domain.Meeting;
import tn.tekup.unitek.reunions.domain.MeetingMinutes;
import tn.tekup.unitek.reunions.domain.MeetingMinutesRepository;
import tn.tekup.unitek.reunions.domain.MeetingStatus;
import tn.tekup.unitek.reunions.domain.MinutesEntry;
import tn.tekup.unitek.reunions.domain.MinutesEntryRepository;
import tn.tekup.unitek.reunions.domain.MinutesReview;
import tn.tekup.unitek.reunions.domain.MinutesReviewRepository;
import tn.tekup.unitek.reunions.domain.MinutesStatus;
import tn.tekup.unitek.reunions.domain.RaaTagRepository;
import tn.tekup.unitek.reunions.domain.ReviewVerdict;
import tn.tekup.unitek.shared.audit.AuditLogger;
import tn.tekup.unitek.shared.security.CurrentUser;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/**
 * The compte rendu: the writer drafts it (points, observations, recommendations, achievements, with RAA tags), sends
 * it to the participants, who approve it or send it back for correction; the organiser validates it, then publishes
 * it. Reopened after publication, it gets a new version and its publication tells the participants it changed.
 */
@Service
@Transactional
public class MinutesService {

    /** One line of the minutes as the writer sends it (id: an existing line, null: a new one). */
    public record EntryData(UUID id, EntryKind kind, UUID agendaItemId, String text, List<UUID> tagIds) {
    }

    private final MeetingService meetings;
    private final MeetingAccess access;
    private final MeetingMinutesRepository minutes;
    private final MinutesEntryRepository entries;
    private final MinutesReviewRepository reviews;
    private final AgendaItemRepository agenda;
    private final RaaTagRepository tags;
    private final MeetingNotices notices;
    private final MeetingPeople people;
    private final AuditLogger audit;

    MinutesService(MeetingService meetings, MeetingAccess access, MeetingMinutesRepository minutes,
            MinutesEntryRepository entries, MinutesReviewRepository reviews, AgendaItemRepository agenda,
            RaaTagRepository tags, MeetingNotices notices, MeetingPeople people, AuditLogger audit) {
        this.meetings = meetings;
        this.access = access;
        this.minutes = minutes;
        this.entries = entries;
        this.reviews = reviews;
        this.agenda = agenda;
        this.tags = tags;
        this.notices = notices;
        this.people = people;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public Optional<MeetingMinutes> of(UUID meetingId) {
        return minutes.findByMeeting_Id(meetingId);
    }

    @Transactional(readOnly = true)
    public List<MinutesEntry> entries(MeetingMinutes m) {
        return entries.findAllByMinutes_IdOrderByPosition(m.getId());
    }

    @Transactional(readOnly = true)
    public List<MinutesReview> reviews(MeetingMinutes m) {
        return reviews.findAllByMinutes_IdOrderByCreatedAt(m.getId());
    }

    /** Saves the draft: the general summary and every line in order (lines left out are removed). */
    public MeetingMinutes save(CurrentUser me, UUID meetingId, String summary, List<EntryData> lines) {
        Meeting meeting = meetings.meeting(meetingId);
        access.requireWriteMinutes(me, meeting);
        if (meeting.getStatus() == MeetingStatus.CANCELLED) {
            throw new BusinessRuleException("meeting.cancelled", "Cette réunion est annulée.");
        }
        MeetingMinutes m = minutes.findByMeeting_Id(meetingId).orElseGet(() -> {
            MeetingMinutes created = new MeetingMinutes();
            created.setMeeting(meeting);
            created.setStatus(MinutesStatus.DRAFT);
            created.setVersionNumber(1);
            meetings.log(meeting, "MINUTES", "Compte rendu commencé");
            return minutes.save(created);
        });
        requireDraft(m);
        m.setSummary(MeetingService.trim(summary));
        Set<UUID> knownTags = new HashSet<>();
        tags.findAll().forEach(t -> knownTags.add(t.getId()));
        List<MinutesEntry> existing = entries.findAllByMinutes_IdOrderByPosition(m.getId());
        Set<UUID> kept = new HashSet<>();
        int position = 0;
        for (EntryData line : lines == null ? List.<EntryData>of() : lines) {
            if (MeetingService.blank(line.text())) {
                continue;
            }
            MinutesEntry e = line.id() == null ? new MinutesEntry() : existing.stream()
                    .filter(x -> x.getId().equals(line.id())).findFirst()
                    .orElseThrow(() -> new NotFoundException("MinutesEntry", line.id()));
            e.setMinutes(m);
            e.setKind(line.kind() == null ? EntryKind.POINT : line.kind());
            e.setAgendaItem(line.agendaItemId() == null ? null : agenda.findById(line.agendaItemId())
                    .filter(a -> a.getMeeting().getId().equals(meetingId))
                    .orElseThrow(() -> new NotFoundException("AgendaItem", line.agendaItemId())));
            e.setText(line.text().trim());
            e.setPosition(position++);
            e.getTagIds().clear();
            for (UUID tagId : line.tagIds() == null ? List.<UUID>of() : line.tagIds()) {
                if (!knownTags.contains(tagId)) {
                    throw new NotFoundException("RaaTag", tagId);
                }
                e.getTagIds().add(tagId);
            }
            kept.add(entries.save(e).getId());
        }
        existing.stream().filter(e -> !kept.contains(e.getId())).forEach(MinutesEntry::archive);
        return m;
    }

    /** Sends the draft to the participants for validation. */
    public MeetingMinutes submit(CurrentUser me, UUID meetingId) {
        Meeting meeting = meetings.meeting(meetingId);
        access.requireWriteMinutes(me, meeting);
        MeetingMinutes m = existing(meetingId);
        requireDraft(m);
        if (entries.findAllByMinutes_IdOrderByPosition(m.getId()).isEmpty() && MeetingService.blank(m.getSummary())) {
            throw new BusinessRuleException("minutes.empty", "Le compte rendu est vide.");
        }
        m.setStatus(MinutesStatus.IN_REVIEW);
        m.setSubmittedAt(Instant.now());
        meetings.log(meeting, "MINUTES", "Compte rendu soumis à validation (version " + m.getVersionNumber() + ")");
        notices.notify(others(me, meeting), "Compte rendu à valider : " + meeting.getTitle(),
                "Relisez-le et validez-le, ou renvoyez-le pour correction.", "Meeting", meeting.getId(),
                MeetingService.link(meeting));
        return m;
    }

    /** A participant approves the minutes, or sends them back to the writer with what to correct. */
    public MeetingMinutes review(CurrentUser me, UUID meetingId, ReviewVerdict verdict, String comment) {
        Meeting meeting = meetings.meeting(meetingId);
        if (!access.isMember(me, meeting)) {
            throw new BusinessRuleException("minutes.notParticipant", "Seuls les participants relisent le compte rendu.");
        }
        MeetingMinutes m = existing(meetingId);
        if (m.getStatus() != MinutesStatus.IN_REVIEW) {
            throw new BusinessRuleException("minutes.notInReview", "Le compte rendu n'est pas en validation.");
        }
        if (verdict == ReviewVerdict.CHANGES_REQUESTED && MeetingService.blank(comment)) {
            throw new BusinessRuleException("minutes.comment", "Dites ce qu'il faut corriger.");
        }
        MinutesReview r = new MinutesReview();
        r.setMinutes(m);
        r.setUserId(me.userId());
        r.setMinutesVersion(m.getVersionNumber());
        r.setVerdict(verdict);
        r.setComment(MeetingService.trim(comment));
        reviews.save(r);
        String name = people.nameOf(me.userId());
        if (verdict == ReviewVerdict.CHANGES_REQUESTED) {
            m.setStatus(MinutesStatus.DRAFT);
            meetings.log(meeting, "MINUTES", "Compte rendu renvoyé pour correction par " + name);
            notices.notify(writers(meeting), "Compte rendu à corriger : " + meeting.getTitle(),
                    name + " : " + comment.trim(), "Meeting", meeting.getId(), MeetingService.link(meeting));
        } else {
            meetings.log(meeting, "MINUTES", "Compte rendu approuvé par " + name);
        }
        return m;
    }

    /** The organiser validates the minutes in validation. */
    public MeetingMinutes validate(CurrentUser me, UUID meetingId) {
        Meeting meeting = meetings.meeting(meetingId);
        access.requireValidateMinutes(me, meeting);
        MeetingMinutes m = existing(meetingId);
        if (m.getStatus() != MinutesStatus.IN_REVIEW) {
            throw new BusinessRuleException("minutes.notInReview", "Soumettez d'abord le compte rendu à validation.");
        }
        m.setStatus(MinutesStatus.VALIDATED);
        m.setValidatedAt(Instant.now());
        m.setValidatedByUserId(me.userId());
        meetings.log(meeting, "MINUTES", "Compte rendu validé");
        return m;
    }

    /** Publishes the validated minutes; everyone in the meeting is told (that they changed, from version 2). */
    public MeetingMinutes publish(CurrentUser me, UUID meetingId) {
        Meeting meeting = meetings.meeting(meetingId);
        access.requireValidateMinutes(me, meeting);
        MeetingMinutes m = existing(meetingId);
        if (m.getStatus() != MinutesStatus.VALIDATED) {
            throw new BusinessRuleException("minutes.notValidated", "Validez le compte rendu avant de le publier.");
        }
        m.setStatus(MinutesStatus.PUBLISHED);
        m.setPublishedAt(Instant.now());
        boolean update = m.getVersionNumber() > 1;
        meetings.log(meeting, "MINUTES", update ? "Compte rendu mis à jour (version " + m.getVersionNumber() + ")"
                : "Compte rendu publié");
        audit.record("reunions", "PUBLISH", "MeetingMinutes", m.getId(), null);
        notices.notify(others(me, meeting), (update ? "Compte rendu mis à jour : " : "Compte rendu publié : ")
                + meeting.getTitle(), MeetingService.when(meeting), "Meeting", meeting.getId(),
                MeetingService.link(meeting));
        return m;
    }

    /** Reopens validated or published minutes for a correction: back to brouillon, as a new version. */
    public MeetingMinutes reopen(CurrentUser me, UUID meetingId) {
        Meeting meeting = meetings.meeting(meetingId);
        if (!access.canValidateMinutes(me, meeting)) {
            access.requireWriteMinutes(me, meeting);
        }
        MeetingMinutes m = existing(meetingId);
        if (m.getStatus() == MinutesStatus.DRAFT) {
            return m;
        }
        if (m.getStatus() == MinutesStatus.PUBLISHED) {
            m.setVersionNumber(m.getVersionNumber() + 1);
        }
        m.setStatus(MinutesStatus.DRAFT);
        m.setValidatedAt(null);
        m.setValidatedByUserId(null);
        meetings.log(meeting, "MINUTES", "Compte rendu rouvert pour correction (version " + m.getVersionNumber() + ")");
        return m;
    }

    private MeetingMinutes existing(UUID meetingId) {
        return minutes.findByMeeting_Id(meetingId)
                .orElseThrow(() -> new BusinessRuleException("minutes.none", "Le compte rendu n'est pas commencé."));
    }

    private static void requireDraft(MeetingMinutes m) {
        if (m.getStatus() != MinutesStatus.DRAFT) {
            throw new BusinessRuleException("minutes.locked",
                    "Le compte rendu n'est plus un brouillon : rouvrez-le pour le modifier.");
        }
    }

    private List<UUID> others(CurrentUser me, Meeting meeting) {
        return meetings.memberIds(meeting).stream().filter(id -> !id.equals(me.userId())).toList();
    }

    private List<UUID> writers(Meeting meeting) {
        List<UUID> ids = new ArrayList<>();
        ids.add(meeting.getOrganizerUserId());
        if (meeting.getWriterUserId() != null && !ids.contains(meeting.getWriterUserId())) {
            ids.add(meeting.getWriterUserId());
        }
        return ids;
    }
}
