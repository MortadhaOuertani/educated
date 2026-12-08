package tn.tekup.unitek.reunions.service;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.reunions.domain.CalendarFeed;
import tn.tekup.unitek.reunions.domain.CalendarFeedRepository;
import tn.tekup.unitek.reunions.domain.LocationKind;
import tn.tekup.unitek.reunions.domain.Meeting;
import tn.tekup.unitek.reunions.domain.MeetingRepository;
import tn.tekup.unitek.reunions.domain.MeetingStatus;
import tn.tekup.unitek.reunions.domain.MeetingType;
import tn.tekup.unitek.reunions.domain.MeetingTypeRepository;
import tn.tekup.unitek.reunions.domain.Recurrence;
import tn.tekup.unitek.shared.security.CurrentUser;
import tn.tekup.unitek.shared.security.Operation;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/**
 * Calendars. Each user has a secret calendar address (iCalendar) that Google Calendar, Outlook or Teams subscribe to:
 * their meetings appear there and follow every change. Meetings exported from Google Calendar or Outlook (.ics) can
 * be imported: a meeting already imported (same UID) is updated, not duplicated.
 */
@Service
@Transactional
public class MeetingCalendarService {

    /** The feed shows the meetings of the last 90 days and every one to come. */
    static final int FEED_PAST_DAYS = 90;

    public record ImportResult(int created, int updated, int skipped) {
    }

    private final CalendarFeedRepository feeds;
    private final MeetingRepository meetings;
    private final MeetingTypeRepository types;
    private final MeetingQueries queries;
    private final MeetingService meetingService;
    private final MeetingAccess access;
    private final SecureRandom random = new SecureRandom();

    MeetingCalendarService(CalendarFeedRepository feeds, MeetingRepository meetings, MeetingTypeRepository types,
            MeetingQueries queries, MeetingService meetingService, MeetingAccess access) {
        this.feeds = feeds;
        this.meetings = meetings;
        this.types = types;
        this.queries = queries;
        this.meetingService = meetingService;
        this.access = access;
    }

    /** The user's calendar token, created the first time. */
    public String token(CurrentUser me) {
        return feeds.findByUserId(me.userId()).map(CalendarFeed::getToken).orElseGet(() -> newFeed(me.userId()));
    }

    /** A new address: the old one stops working (if it was shared by mistake). */
    public String resetToken(CurrentUser me) {
        feeds.findByUserId(me.userId()).ifPresent(f -> {
            f.archive();
            feeds.flush();
        });
        return newFeed(me.userId());
    }

    private String newFeed(UUID userId) {
        byte[] bytes = new byte[24];
        random.nextBytes(bytes);
        CalendarFeed feed = new CalendarFeed();
        feed.setUserId(userId);
        feed.setToken(HexFormat.of().formatHex(bytes));
        return feeds.save(feed).getToken();
    }

    /** The calendar of the feed's owner, or empty when the token is unknown (in the current establishment). */
    @Transactional(readOnly = true)
    public java.util.Optional<String> feed(String token) {
        return feeds.findByToken(token).map(f -> {
            CurrentUser owner = new CurrentUser(f.getUserId(), null, null, null, null, null, null, null, false);
            List<Meeting> mine = queries.search(owner, new MeetingQueries.Filter("mine",
                    LocalDate.now(Ics.ZONE).minusDays(FEED_PAST_DAYS), null, null, null, null, null, null, null,
                    null, null, null, null, null));
            return Ics.calendar("PUBLISH", mine.stream().map(meetingService::event).toList());
        });
    }

    /** One meeting as an .ics file, to add it to any calendar. */
    @Transactional(readOnly = true)
    public String ics(CurrentUser me, UUID meetingId) {
        Meeting m = meetingService.meeting(meetingId);
        access.requireSee(me, m);
        return Ics.calendar("PUBLISH", List.of(meetingService.event(m)));
    }

    /**
     * Imports the events of an .ics file as meetings of the given type, organised by the user. An event imported
     * before (same UID) is updated when its sequence is newer; a cancelled one cancels the meeting.
     */
    public ImportResult importIcs(CurrentUser me, String text, UUID typeId) {
        if (!me.administrative() && !access.can("Meeting", Operation.CREATE)) {
            throw new org.springframework.security.access.AccessDeniedException("Vous ne pouvez pas créer de réunion.");
        }
        MeetingType type = types.findById(typeId).orElseThrow(() -> new NotFoundException("MeetingType", typeId));
        List<Ics.Imported> events = Ics.read(text == null ? "" : text);
        if (events.isEmpty()) {
            throw new BusinessRuleException("calendar.empty", "Ce fichier ne contient aucun événement.");
        }
        int created = 0;
        int updated = 0;
        int skipped = 0;
        for (Ics.Imported e : events) {
            Meeting m = meetings.findAllByIcalUid(e.uid()).stream().findFirst().orElse(null);
            boolean isNew = m == null;
            if (isNew) {
                if (e.cancelled()) {
                    skipped++;
                    continue;
                }
                m = new Meeting();
                m.setIcalUid(e.uid());
                m.setOrganizerUserId(me.userId());
                m.setType(type);
                m.setStatus(MeetingStatus.SCHEDULED);
                m.setRecurrence(Recurrence.NONE);
                m.setExternalSource("ICS");
                m.setLocationKind(MeetingService.blank(e.url()) ? LocationKind.ROOM : LocationKind.REMOTE);
                created++;
            } else if (!access.canManage(me, m) || e.sequence() < m.getIcalSequence()) {
                skipped++;
                continue;
            } else {
                updated++;
            }
            m.setTitle(MeetingService.blank(e.summary()) ? "Réunion" : e.summary().trim());
            m.setPurpose(MeetingService.trim(e.description()));
            m.setMeetingDate(e.date());
            m.setStartsAt(e.start());
            m.setEndsAt(e.end());
            m.setLocationDetail(MeetingService.trim(e.location()));
            m.setVideoLink(MeetingService.trim(e.url()));
            m.setIcalSequence(Math.max(e.sequence(), m.getIcalSequence()));
            m.setAcademicYearId(meetingService.academicYearOf(e.date()));
            if (e.cancelled()) {
                m.setStatus(MeetingStatus.CANCELLED);
                m.setCancelReason("Annulée dans le calendrier d'origine");
            }
            Meeting saved = meetings.save(m);
            if (isNew) {
                meetingService.addOrganizer(saved);
            }
            meetingService.log(saved, "IMPORTED", "Importée depuis un calendrier (.ics)");
        }
        return new ImportResult(created, updated, skipped);
    }
}
