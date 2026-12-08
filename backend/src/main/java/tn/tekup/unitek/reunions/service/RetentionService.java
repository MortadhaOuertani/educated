package tn.tekup.unitek.reunions.service;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.reunions.domain.ActionEventRepository;
import tn.tekup.unitek.reunions.domain.AgendaItemRepository;
import tn.tekup.unitek.reunions.domain.DecisionRepository;
import tn.tekup.unitek.reunions.domain.Meeting;
import tn.tekup.unitek.reunions.domain.MeetingActionRepository;
import tn.tekup.unitek.reunions.domain.MeetingDocumentRepository;
import tn.tekup.unitek.reunions.domain.MeetingLogRepository;
import tn.tekup.unitek.reunions.domain.MeetingMinutesRepository;
import tn.tekup.unitek.reunions.domain.MeetingParticipantRepository;
import tn.tekup.unitek.reunions.domain.MeetingRepository;
import tn.tekup.unitek.reunions.domain.MinutesEntryRepository;
import tn.tekup.unitek.reunions.domain.MinutesReviewRepository;
import tn.tekup.unitek.shared.audit.AuditLogger;

/**
 * The retention rule: a meeting is kept for the years its type says (« durée de conservation »), counted from its
 * date; then it is removed from Educated with everything attached to it (archived, as all business data). Types
 * without a duration are kept for ever. Nothing happens by itself: a manager looks at the list and applies it.
 */
@Service
@Transactional
public class RetentionService {

    private final MeetingRepository meetings;
    private final MeetingParticipantRepository participants;
    private final AgendaItemRepository agenda;
    private final MeetingDocumentRepository documents;
    private final MeetingMinutesRepository minutes;
    private final MinutesEntryRepository entries;
    private final MinutesReviewRepository reviews;
    private final DecisionRepository decisions;
    private final MeetingActionRepository actions;
    private final ActionEventRepository events;
    private final MeetingLogRepository logs;
    private final AuditLogger audit;

    RetentionService(MeetingRepository meetings, MeetingParticipantRepository participants,
            AgendaItemRepository agenda, MeetingDocumentRepository documents, MeetingMinutesRepository minutes,
            MinutesEntryRepository entries, MinutesReviewRepository reviews, DecisionRepository decisions,
            MeetingActionRepository actions, ActionEventRepository events, MeetingLogRepository logs,
            AuditLogger audit) {
        this.meetings = meetings;
        this.participants = participants;
        this.agenda = agenda;
        this.documents = documents;
        this.minutes = minutes;
        this.entries = entries;
        this.reviews = reviews;
        this.decisions = decisions;
        this.actions = actions;
        this.events = events;
        this.logs = logs;
        this.audit = audit;
    }

    /** The meetings past their retention on the given day, the oldest first. */
    @Transactional(readOnly = true)
    public List<Meeting> expired(LocalDate today) {
        return meetings.findAll().stream()
                .filter(m -> m.getType().getRetentionYears() != null
                        && m.getMeetingDate().plusYears(m.getType().getRetentionYears()).isBefore(today))
                .sorted(java.util.Comparator.comparing(Meeting::getMeetingDate)).toList();
    }

    /** Removes the expired meetings and what is attached to them; returns how many. */
    public int apply(LocalDate today) {
        List<Meeting> expired = expired(today);
        for (Meeting m : expired) {
            UUID id = m.getId();
            participants.findAllByMeeting_IdOrderByCreatedAt(id).forEach(p -> p.archive());
            documents.findAllByMeeting_IdOrderByTitleAscVersionNumberDesc(id).forEach(d -> d.archive());
            minutes.findByMeeting_Id(id).ifPresent(mm -> {
                entries.findAllByMinutes_IdOrderByPosition(mm.getId()).forEach(e -> e.archive());
                reviews.findAllByMinutes_IdOrderByCreatedAt(mm.getId()).forEach(r -> r.archive());
                mm.archive();
            });
            actions.findAllByMeeting_IdOrderByCreatedAt(id).forEach(a -> {
                events.findAllByAction_IdOrderByCreatedAt(a.getId()).forEach(e -> e.archive());
                a.archive();
            });
            actions.findAllByFollowUpMeeting_IdOrderByCreatedAt(id).forEach(a -> a.setFollowUpMeeting(null));
            decisions.findAllByMeeting_IdOrderByPosition(id).forEach(d -> d.archive());
            agenda.findAllByMeeting_IdOrderByPosition(id).forEach(a -> a.archive());
            logs.findAllByMeeting_IdOrderByCreatedAtDesc(id).forEach(l -> l.archive());
            m.archive();
            audit.record("reunions", "RETENTION", "Meeting", id, null);
        }
        return expired.size();
    }
}
