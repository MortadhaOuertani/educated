package tn.tekup.unitek.reunions.service;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import tn.tekup.unitek.communication.api.MeetingNotices;
import tn.tekup.unitek.communication.api.MeetingPeople;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.parametrage.api.RoomInfo;
import tn.tekup.unitek.reunions.domain.AgendaItem;
import tn.tekup.unitek.reunions.domain.AgendaItemRepository;
import tn.tekup.unitek.reunions.domain.Attendance;
import tn.tekup.unitek.reunions.domain.LocationKind;
import tn.tekup.unitek.reunions.domain.Meeting;
import tn.tekup.unitek.reunions.domain.MeetingDocument;
import tn.tekup.unitek.reunions.domain.MeetingDocumentRepository;
import tn.tekup.unitek.reunions.domain.MeetingLog;
import tn.tekup.unitek.reunions.domain.MeetingLogRepository;
import tn.tekup.unitek.reunions.domain.MeetingParticipant;
import tn.tekup.unitek.reunions.domain.MeetingParticipantRepository;
import tn.tekup.unitek.reunions.domain.MeetingRepository;
import tn.tekup.unitek.reunions.domain.MeetingStatus;
import tn.tekup.unitek.reunions.domain.MeetingType;
import tn.tekup.unitek.reunions.domain.MeetingTypeRepository;
import tn.tekup.unitek.reunions.domain.ParticipantResponse;
import tn.tekup.unitek.reunions.domain.Recurrence;
import tn.tekup.unitek.reunions.domain.StructuralProject;
import tn.tekup.unitek.reunions.domain.StructuralProjectRepository;
import tn.tekup.unitek.shared.audit.AuditLogger;
import tn.tekup.unitek.shared.files.FileStorage;
import tn.tekup.unitek.shared.files.StoredFile;
import tn.tekup.unitek.shared.security.CurrentUser;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/**
 * Planning a meeting and everything around it before it takes place: its details, repetitions, participants and their
 * answers, attendance, the ordre du jour and the documents. Participants are told by an Educated notification and by
 * e-mail (with a calendar invitation) when they are invited, when the meeting changes and when it is cancelled.
 */
@Service
@Transactional
public class MeetingService {

    /** A meeting repeats at most this many times. */
    static final int MAX_OCCURRENCES = 60;

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("EEEE d MMMM yyyy", Locale.FRENCH);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH'h'mm");

    /** What the organiser fills in. */
    public record MeetingData(String title, String purpose, UUID typeId, UUID projectId, UUID departmentId,
            LocalDate meetingDate, LocalTime startsAt, LocalTime endsAt, LocationKind locationKind, UUID roomId,
            String locationDetail, String videoLink, UUID writerUserId, boolean confidential) {
    }

    /** How it repeats: until a date (weekly, monthly) or on chosen dates (custom). */
    public record Repeat(Recurrence recurrence, LocalDate until, List<LocalDate> dates) {
        public static final Repeat ONCE = new Repeat(Recurrence.NONE, null, List.of());
    }

    /** A choice of the participant picker ("staff:all", "ens:dep:{id}", "ens:{teacherId}"...). */
    public record Invitees(List<String> keys, boolean required) {
    }

    /** A guest from outside the establishment. */
    public record Guest(String name, String email, boolean required) {
    }

    public record AttendanceLine(UUID participantId, Attendance attendance, String reason) {
    }

    public record AgendaData(String title, UUID presenterUserId, Integer durationMinutes, String notes) {
    }

    private final MeetingRepository meetings;
    private final MeetingTypeRepository types;
    private final StructuralProjectRepository projects;
    private final MeetingParticipantRepository participants;
    private final AgendaItemRepository agenda;
    private final MeetingDocumentRepository documents;
    private final MeetingLogRepository logs;
    private final MeetingAccess access;
    private final MeetingPeople people;
    private final MeetingNotices notices;
    private final ParametrageDirectory parametrage;
    private final FileStorage files;
    private final AuditLogger audit;

    MeetingService(MeetingRepository meetings, MeetingTypeRepository types, StructuralProjectRepository projects,
            MeetingParticipantRepository participants, AgendaItemRepository agenda,
            MeetingDocumentRepository documents, MeetingLogRepository logs, MeetingAccess access,
            MeetingPeople people, MeetingNotices notices, ParametrageDirectory parametrage, FileStorage files,
            AuditLogger audit) {
        this.meetings = meetings;
        this.types = types;
        this.projects = projects;
        this.participants = participants;
        this.agenda = agenda;
        this.documents = documents;
        this.logs = logs;
        this.access = access;
        this.people = people;
        this.notices = notices;
        this.parametrage = parametrage;
        this.files = files;
        this.audit = audit;
    }

    public Meeting meeting(UUID id) {
        return meetings.findById(id).orElseThrow(() -> new NotFoundException("Meeting", id));
    }

    // ---- Planning -------------------------------------------------------------------------------------------------

    /**
     * Creates the meeting, or all its occurrences when it repeats (they share a series id), with the same
     * participants and ordre du jour; the participants receive one invitation for all the dates.
     */
    public List<Meeting> create(CurrentUser me, MeetingData data, Repeat repeat, List<Invitees> invitees,
            List<Guest> guests, List<AgendaData> items) {
        List<LocalDate> dates = datesOf(data.meetingDate(), repeat == null ? Repeat.ONCE : repeat);
        UUID seriesId = dates.size() > 1 ? UUID.randomUUID() : null;
        List<Meeting> created = new ArrayList<>();
        // Each person once; required when one of their groups is.
        java.util.Map<UUID, Boolean> invited = new java.util.LinkedHashMap<>();
        for (Invitees group : invitees == null ? List.<Invitees>of() : invitees) {
            if (group.keys() != null && !group.keys().isEmpty()) {
                people.resolve(me, group.keys()).forEach(p -> invited.merge(p.userId(), group.required(),
                        Boolean::logicalOr));
            }
        }
        for (LocalDate date : dates) {
            Meeting m = new Meeting();
            m.setOrganizerUserId(me.userId());
            m.setStatus(MeetingStatus.SCHEDULED);
            m.setRecurrence(repeat == null ? Recurrence.NONE : repeat.recurrence());
            m.setSeriesId(seriesId);
            m.setIcalUid(UUID.randomUUID() + "@educated");
            apply(m, data, date);
            Meeting saved = meetings.save(m);
            addPerson(saved, me.userId(), true, ParticipantResponse.ACCEPTED);
            invited.forEach((userId, required) -> addPerson(saved, userId, required, ParticipantResponse.PENDING));
            for (Guest g : guests == null ? List.<Guest>of() : guests) {
                addGuest(saved, g);
            }
            if (saved.getWriterUserId() != null) {
                addPerson(saved, saved.getWriterUserId(), true, ParticipantResponse.PENDING);
            }
            int position = 0;
            for (AgendaData item : items == null ? List.<AgendaData>of() : items) {
                AgendaItem a = new AgendaItem();
                a.setMeeting(saved);
                a.setPosition(position++);
                applyItem(a, item);
                agenda.save(a);
            }
            log(saved, "CREATED", dates.size() > 1 ? "Réunion planifiée (" + dates.size() + " dates)"
                    : "Réunion planifiée");
            created.add(saved);
        }
        audit.record("reunions", "CREATE", "Meeting", created.getFirst().getId(), null);
        invite(created, "Invitation", null);
        return created;
    }

    /** The dates of the occurrences: the first, then every week or month until the given day, or the chosen days. */
    static List<LocalDate> datesOf(LocalDate first, Repeat repeat) {
        Set<LocalDate> dates = new LinkedHashSet<>();
        dates.add(first);
        switch (repeat.recurrence()) {
            case WEEKLY, MONTHLY -> {
                if (repeat.until() == null || repeat.until().isBefore(first)) {
                    throw new BusinessRuleException("meeting.repeatUntil",
                            "Indiquez jusqu'à quelle date la réunion se répète.");
                }
                for (int i = 1; ; i++) {
                    LocalDate next = repeat.recurrence() == Recurrence.WEEKLY ? first.plusWeeks(i)
                            : first.plusMonths(i);
                    if (next.isAfter(repeat.until())) {
                        break;
                    }
                    dates.add(next);
                    if (dates.size() > MAX_OCCURRENCES) {
                        throw tooMany();
                    }
                }
            }
            case CUSTOM -> {
                if (repeat.dates() == null || repeat.dates().isEmpty()) {
                    throw new BusinessRuleException("meeting.repeatDates", "Choisissez les dates des réunions.");
                }
                repeat.dates().stream().filter(Objects::nonNull).sorted().forEach(dates::add);
                if (dates.size() > MAX_OCCURRENCES) {
                    throw tooMany();
                }
            }
            default -> {
                // once
            }
        }
        return dates.stream().sorted().toList();
    }

    private static BusinessRuleException tooMany() {
        return new BusinessRuleException("meeting.tooManyDates",
                "Une réunion se répète au plus " + MAX_OCCURRENCES + " fois.");
    }

    /** Changes the meeting (and, with applyToSeries, its later occurrences, keeping their dates). */
    public Meeting update(CurrentUser me, UUID id, MeetingData data, boolean applyToSeries) {
        Meeting m = meeting(id);
        access.requireManage(me, m);
        requireNotCancelled(m);
        boolean moved = !m.getMeetingDate().equals(data.meetingDate()) || !m.getStartsAt().equals(data.startsAt())
                || !m.getEndsAt().equals(data.endsAt());
        apply(m, data, data.meetingDate());
        m.setIcalSequence(m.getIcalSequence() + 1);
        if (m.getWriterUserId() != null) {
            addPerson(m, m.getWriterUserId(), true, ParticipantResponse.PENDING);
        }
        log(m, "UPDATED", moved ? "Réunion modifiée, nouvel horaire : " + when(m) : "Réunion modifiée");
        List<Meeting> changed = new ArrayList<>(List.of(m));
        if (applyToSeries && m.getSeriesId() != null) {
            for (Meeting other : meetings.findAllBySeriesIdOrderByMeetingDate(m.getSeriesId())) {
                if (other.getId().equals(m.getId()) || other.getMeetingDate().isBefore(m.getMeetingDate())
                        || other.getStatus() == MeetingStatus.CANCELLED) {
                    continue;
                }
                apply(other, data, other.getMeetingDate());
                other.setIcalSequence(other.getIcalSequence() + 1);
                log(other, "UPDATED", "Réunion modifiée avec la série");
                changed.add(other);
            }
        }
        invite(changed, "Réunion modifiée", null);
        return m;
    }

    /** Moves the meeting to another day or time; it shows as « reportée ». */
    public Meeting postpone(CurrentUser me, UUID id, LocalDate date, LocalTime startsAt, LocalTime endsAt,
            String reason) {
        Meeting m = meeting(id);
        access.requireManage(me, m);
        requireNotCancelled(m);
        String before = when(m);
        checkTimes(startsAt, endsAt);
        m.setMeetingDate(date);
        m.setStartsAt(startsAt);
        m.setEndsAt(endsAt);
        m.setAcademicYearId(academicYearOf(date));
        m.setStatus(MeetingStatus.POSTPONED);
        m.setRemindedAt(null);
        m.setIcalSequence(m.getIcalSequence() + 1);
        log(m, "POSTPONED", "Reportée du " + before + " au " + when(m) + (blank(reason) ? "" : " : " + reason));
        invite(List.of(m), "Réunion reportée", reason);
        return m;
    }

    /** Cancels the meeting (and, with wholeSeries, its later occurrences); the participants are told why. */
    public Meeting cancel(CurrentUser me, UUID id, String reason, boolean wholeSeries) {
        Meeting m = meeting(id);
        access.requireManage(me, m);
        requireNotCancelled(m);
        if (blank(reason)) {
            throw new BusinessRuleException("meeting.cancelReason", "Indiquez le motif de l'annulation.");
        }
        List<Meeting> cancelled = new ArrayList<>(List.of(m));
        if (wholeSeries && m.getSeriesId() != null) {
            meetings.findAllBySeriesIdOrderByMeetingDate(m.getSeriesId()).stream()
                    .filter(o -> !o.getId().equals(m.getId()) && !o.getMeetingDate().isBefore(m.getMeetingDate())
                            && o.getStatus() != MeetingStatus.CANCELLED)
                    .forEach(cancelled::add);
        }
        for (Meeting c : cancelled) {
            c.setStatus(MeetingStatus.CANCELLED);
            c.setCancelReason(reason.trim());
            c.setIcalSequence(c.getIcalSequence() + 1);
            log(c, "CANCELLED", "Réunion annulée : " + reason.trim());
        }
        audit.record("reunions", "CANCEL", "Meeting", m.getId(), null);
        invite(cancelled, "Réunion annulée", reason);
        return m;
    }

    private void apply(Meeting m, MeetingData data, LocalDate date) {
        if (blank(data.title())) {
            throw new BusinessRuleException("meeting.title", "Donnez un titre à la réunion.");
        }
        checkTimes(data.startsAt(), data.endsAt());
        MeetingType type = types.findById(data.typeId())
                .orElseThrow(() -> new NotFoundException("MeetingType", data.typeId()));
        if (!type.isActive() && (m.getType() == null || !m.getType().getId().equals(type.getId()))) {
            throw new BusinessRuleException("meeting.typeInactive",
                    "Le type " + type.getCode() + " n'est pas utilisé pour l'instant.");
        }
        StructuralProject project = data.projectId() == null ? null : projects.findById(data.projectId())
                .orElseThrow(() -> new NotFoundException("StructuralProject", data.projectId()));
        if (data.departmentId() != null && parametrage.findDepartment(data.departmentId()).isEmpty()) {
            throw new NotFoundException("Department", data.departmentId());
        }
        LocationKind kind = data.locationKind() == null ? LocationKind.ROOM : data.locationKind();
        if (kind == LocationKind.ROOM && data.roomId() != null && parametrage.findRoom(data.roomId()).isEmpty()) {
            throw new NotFoundException("Room", data.roomId());
        }
        if (kind == LocationKind.REMOTE && blank(data.videoLink())) {
            throw new BusinessRuleException("meeting.videoLink", "Une réunion à distance a besoin d'un lien visio.");
        }
        m.setTitle(data.title().trim());
        m.setPurpose(trim(data.purpose()));
        m.setType(type);
        m.setProject(project);
        m.setDepartmentId(data.departmentId());
        m.setMeetingDate(date);
        m.setStartsAt(data.startsAt());
        m.setEndsAt(data.endsAt());
        m.setLocationKind(kind);
        m.setRoomId(kind == LocationKind.ROOM ? data.roomId() : null);
        m.setLocationDetail(trim(data.locationDetail()));
        m.setVideoLink(trim(data.videoLink()));
        m.setWriterUserId(data.writerUserId());
        m.setConfidential(data.confidential());
        m.setAcademicYearId(academicYearOf(date));
    }

    private static void checkTimes(LocalTime startsAt, LocalTime endsAt) {
        if (startsAt == null || endsAt == null || !endsAt.isAfter(startsAt)) {
            throw new BusinessRuleException("meeting.times", "L'heure de fin doit suivre l'heure de début.");
        }
    }

    private static void requireNotCancelled(Meeting m) {
        if (m.getStatus() == MeetingStatus.CANCELLED) {
            throw new BusinessRuleException("meeting.cancelled", "Cette réunion est annulée.");
        }
    }

    // ---- Participants ---------------------------------------------------------------------------------------------

    public List<MeetingParticipant> participants(UUID meetingId) {
        return participants.findAllByMeeting_IdOrderByCreatedAt(meetingId);
    }

    /** Invites more people (by group, fonction, department or one by one); only the new ones are told. */
    public List<MeetingParticipant> invite(CurrentUser me, UUID id, Invitees invitees, Guest guest) {
        Meeting m = meeting(id);
        access.requireManage(me, m);
        requireNotCancelled(m);
        List<MeetingParticipant> added = new ArrayList<>();
        if (invitees != null && invitees.keys() != null && !invitees.keys().isEmpty()) {
            for (MeetingPeople.Person p : people.resolve(me, invitees.keys())) {
                MeetingParticipant participant = addPerson(m, p.userId(), invitees.required(),
                        ParticipantResponse.PENDING);
                if (participant != null) {
                    added.add(participant);
                }
            }
        }
        if (guest != null) {
            MeetingParticipant participant = addGuest(m, guest);
            if (participant != null) {
                added.add(participant);
            }
        }
        if (added.isEmpty()) {
            throw new BusinessRuleException("meeting.nobodyNew", "Ces personnes sont déjà invitées.");
        }
        log(m, "INVITED", added.size() + " participant(s) ajouté(s)");
        sendInvitation(List.of(m), added, "Invitation", null);
        return added;
    }

    /** The organiser takes part in their meeting (an imported one, for example). */
    public void addOrganizer(Meeting m) {
        addPerson(m, m.getOrganizerUserId(), true, ParticipantResponse.ACCEPTED);
    }

    /** The academic year a day falls in, if any. */
    public UUID academicYearOf(LocalDate date) {
        return parametrage.academicYearOn(date).map(y -> y.id()).orElse(null);
    }

    /** Adds the account unless it is already a participant; returns the new participant, or null. */
    private MeetingParticipant addPerson(Meeting m, UUID userId, boolean required, ParticipantResponse response) {
        boolean known = participants.findAllByMeeting_IdOrderByCreatedAt(m.getId()).stream()
                .anyMatch(p -> userId.equals(p.getUserId()));
        if (known) {
            return null;
        }
        MeetingParticipant p = new MeetingParticipant();
        p.setMeeting(m);
        p.setUserId(userId);
        p.setRequired(required);
        p.setResponse(response);
        return participants.save(p);
    }

    private MeetingParticipant addGuest(Meeting m, Guest guest) {
        if (blank(guest.name())) {
            throw new BusinessRuleException("meeting.guestName", "Indiquez le nom de l'invité.");
        }
        String email = trim(guest.email());
        if (email != null && participants.findAllByMeeting_IdOrderByCreatedAt(m.getId()).stream()
                .anyMatch(p -> email.equalsIgnoreCase(p.getExternalEmail()))) {
            return null;
        }
        MeetingParticipant p = new MeetingParticipant();
        p.setMeeting(m);
        p.setExternalName(guest.name().trim());
        p.setExternalEmail(email);
        p.setRequired(guest.required());
        p.setResponse(ParticipantResponse.PENDING);
        return participants.save(p);
    }

    public MeetingParticipant setRequired(CurrentUser me, UUID meetingId, UUID participantId, boolean required) {
        Meeting m = meeting(meetingId);
        access.requireManage(me, m);
        MeetingParticipant p = participantOf(m, participantId);
        p.setRequired(required);
        return p;
    }

    public void removeParticipant(CurrentUser me, UUID meetingId, UUID participantId) {
        Meeting m = meeting(meetingId);
        access.requireManage(me, m);
        MeetingParticipant p = participantOf(m, participantId);
        if (m.getOrganizerUserId().equals(p.getUserId())) {
            throw new BusinessRuleException("meeting.organizerStays", "L'organisateur reste participant.");
        }
        p.archive();
        log(m, "UNINVITED", nameOf(p) + " retiré(e) des participants");
    }

    /** The participant's own answer: confirmé, refusé or indisponible, with a note. */
    public MeetingParticipant respond(CurrentUser me, UUID meetingId, ParticipantResponse response, String note) {
        Meeting m = meeting(meetingId);
        requireNotCancelled(m);
        MeetingParticipant p = access.participantOf(me, m);
        if (p == null) {
            throw new BusinessRuleException("meeting.notInvited", "Vous n'êtes pas invité(e) à cette réunion.");
        }
        if (response == null || response == ParticipantResponse.PENDING) {
            throw new BusinessRuleException("meeting.response", "Choisissez votre réponse.");
        }
        p.setResponse(response);
        p.setResponseNote(trim(note));
        p.setRespondedAt(java.time.Instant.now());
        if (response != ParticipantResponse.ACCEPTED && !me.userId().equals(m.getOrganizerUserId())) {
            notices.notify(List.of(m.getOrganizerUserId()), people.nameOf(me.userId()) + " ne participera pas",
                    m.getTitle() + " · " + when(m) + (blank(note) ? "" : " · " + note.trim()), "Meeting",
                    m.getId(), link(m));
        }
        return p;
    }

    /** Who came: présent, absent or excusé, with the reason of an absence. The organiser or the writer fill it in. */
    public List<MeetingParticipant> attendance(CurrentUser me, UUID meetingId, List<AttendanceLine> lines) {
        Meeting m = meeting(meetingId);
        if (!access.canManage(me, m) && !access.isWriter(me, m)) {
            access.requireManage(me, m);
        }
        requireNotCancelled(m);
        for (AttendanceLine line : lines) {
            MeetingParticipant p = participantOf(m, line.participantId());
            p.setAttendance(line.attendance());
            p.setAbsenceReason(line.attendance() == Attendance.PRESENT ? null : trim(line.reason()));
        }
        log(m, "ATTENDANCE", "Présences enregistrées");
        return participants(meetingId);
    }

    /** Sends the invitation again to the participants who have not answered (or to everyone). */
    public int remind(CurrentUser me, UUID meetingId, boolean onlyPending) {
        Meeting m = meeting(meetingId);
        access.requireManage(me, m);
        requireNotCancelled(m);
        List<MeetingParticipant> targets = participants(meetingId).stream()
                .filter(p -> !onlyPending || p.getResponse() == ParticipantResponse.PENDING)
                .filter(p -> !m.getOrganizerUserId().equals(p.getUserId())).toList();
        sendInvitation(List.of(m), targets, "Rappel", null);
        log(m, "REMINDED", "Rappel envoyé à " + targets.size() + " participant(s)");
        return targets.size();
    }

    private MeetingParticipant participantOf(Meeting m, UUID participantId) {
        MeetingParticipant p = participants.findById(participantId)
                .orElseThrow(() -> new NotFoundException("MeetingParticipant", participantId));
        if (!p.getMeeting().getId().equals(m.getId())) {
            throw new NotFoundException("MeetingParticipant", participantId);
        }
        return p;
    }

    public String nameOf(MeetingParticipant p) {
        return p.getUserId() != null ? people.nameOf(p.getUserId()) : p.getExternalName();
    }

    // ---- Ordre du jour --------------------------------------------------------------------------------------------

    public AgendaItem addItem(CurrentUser me, UUID meetingId, AgendaData data) {
        Meeting m = meeting(meetingId);
        access.requireManage(me, m);
        AgendaItem a = new AgendaItem();
        a.setMeeting(m);
        a.setPosition(agenda.findAllByMeeting_IdOrderByPosition(meetingId).size());
        applyItem(a, data);
        log(m, "AGENDA", "Point ajouté : " + a.getTitle());
        return agenda.save(a);
    }

    public AgendaItem updateItem(CurrentUser me, UUID meetingId, UUID itemId, AgendaData data) {
        Meeting m = meeting(meetingId);
        access.requireManage(me, m);
        AgendaItem a = itemOf(m, itemId);
        applyItem(a, data);
        return a;
    }

    public void deleteItem(CurrentUser me, UUID meetingId, UUID itemId) {
        Meeting m = meeting(meetingId);
        access.requireManage(me, m);
        AgendaItem a = itemOf(m, itemId);
        a.archive();
        log(m, "AGENDA", "Point retiré : " + a.getTitle());
        int position = 0;
        for (AgendaItem other : agenda.findAllByMeeting_IdOrderByPosition(meetingId)) {
            if (!other.getId().equals(itemId)) {
                other.setPosition(position++);
            }
        }
    }

    /** Puts the points in the given order. */
    public List<AgendaItem> reorder(CurrentUser me, UUID meetingId, List<UUID> itemIds) {
        Meeting m = meeting(meetingId);
        access.requireManage(me, m);
        List<AgendaItem> items = agenda.findAllByMeeting_IdOrderByPosition(meetingId);
        if (items.size() != itemIds.size() || !items.stream().allMatch(i -> itemIds.contains(i.getId()))) {
            throw new BusinessRuleException("agenda.order", "Donnez l'ordre de tous les points.");
        }
        items.forEach(i -> i.setPosition(itemIds.indexOf(i.getId())));
        return agenda.findAllByMeeting_IdOrderByPosition(meetingId);
    }

    private AgendaItem itemOf(Meeting m, UUID itemId) {
        AgendaItem a = agenda.findById(itemId).orElseThrow(() -> new NotFoundException("AgendaItem", itemId));
        if (!a.getMeeting().getId().equals(m.getId())) {
            throw new NotFoundException("AgendaItem", itemId);
        }
        return a;
    }

    private static void applyItem(AgendaItem a, AgendaData data) {
        if (blank(data.title())) {
            throw new BusinessRuleException("agenda.title", "Donnez un intitulé au point.");
        }
        if (data.durationMinutes() != null && data.durationMinutes() < 0) {
            throw new BusinessRuleException("agenda.duration", "La durée ne peut pas être négative.");
        }
        a.setTitle(data.title().trim());
        a.setPresenterUserId(data.presenterUserId());
        a.setDurationMinutes(data.durationMinutes());
        a.setNotes(trim(data.notes()));
    }

    // ---- Documents ------------------------------------------------------------------------------------------------

    /**
     * Adds a document, or a new version of one (documentKey). Every version is kept. The organiser, the writer and
     * the presenters of the meeting may add documents.
     */
    public MeetingDocument upload(CurrentUser me, UUID meetingId, MultipartFile file, String title,
            UUID agendaItemId, boolean confidential, UUID documentKey) {
        Meeting m = meeting(meetingId);
        boolean presenter = agenda.findAllByMeeting_IdOrderByPosition(meetingId).stream()
                .anyMatch(a -> me.userId().equals(a.getPresenterUserId()));
        if (!access.canManage(me, m) && !access.isWriter(me, m) && !presenter) {
            access.requireManage(me, m);
        }
        UUID fileId = files.store(file, FileStorage.MAX_MATERIAL_BYTES, FileStorage.DOCUMENT_TYPES);
        MeetingDocument d = new MeetingDocument();
        d.setMeeting(m);
        if (documentKey != null) {
            List<MeetingDocument> versions = documents.findAllByDocumentKeyOrderByVersionNumberDesc(documentKey);
            if (versions.isEmpty() || !versions.getFirst().getMeeting().getId().equals(meetingId)) {
                throw new NotFoundException("MeetingDocument", documentKey);
            }
            MeetingDocument latest = versions.getFirst();
            d.setDocumentKey(documentKey);
            d.setVersionNumber(latest.getVersionNumber() + 1);
            d.setTitle(blank(title) ? latest.getTitle() : title.trim());
            d.setAgendaItem(latest.getAgendaItem());
            d.setConfidential(latest.isConfidential());
        } else {
            d.setDocumentKey(UUID.randomUUID());
            d.setVersionNumber(1);
            d.setTitle(blank(title) ? file.getOriginalFilename() : title.trim());
            d.setAgendaItem(agendaItemId == null ? null : itemOf(m, agendaItemId));
            d.setConfidential(confidential);
        }
        StoredFile stored = files.get(fileId);
        d.setFileId(fileId);
        d.setFileName(stored == null ? file.getOriginalFilename() : stored.getOriginalName());
        d.setContentType(stored == null ? file.getContentType() : stored.getContentType());
        d.setSizeBytes(stored == null ? file.getSize() : stored.getSizeBytes());
        MeetingDocument saved = documents.save(d);
        log(m, "DOCUMENT", (d.getVersionNumber() > 1 ? "Nouvelle version (v" + d.getVersionNumber() + ") : "
                : "Document ajouté : ") + d.getTitle());
        return saved;
    }

    /** Removes a document with all its versions. */
    public void deleteDocument(CurrentUser me, UUID meetingId, UUID documentKey) {
        Meeting m = meeting(meetingId);
        access.requireManage(me, m);
        List<MeetingDocument> versions = documents.findAllByDocumentKeyOrderByVersionNumberDesc(documentKey).stream()
                .filter(d -> d.getMeeting().getId().equals(meetingId)).toList();
        if (versions.isEmpty()) {
            throw new NotFoundException("MeetingDocument", documentKey);
        }
        versions.forEach(MeetingDocument::archive);
        log(m, "DOCUMENT", "Document retiré : " + versions.getFirst().getTitle());
    }

    /** A short-lived link to one version, for someone who may see the meeting (and its confidential documents). */
    @Transactional(readOnly = true)
    public String documentLink(CurrentUser me, UUID meetingId, UUID documentId) {
        Meeting m = meeting(meetingId);
        access.requireSee(me, m);
        MeetingDocument d = documents.findById(documentId)
                .orElseThrow(() -> new NotFoundException("MeetingDocument", documentId));
        if (!d.getMeeting().getId().equals(meetingId)
                || (d.isConfidential() && !access.canSeeConfidentialDocuments(me, m))) {
            throw new NotFoundException("MeetingDocument", documentId);
        }
        return files.downloadUrl(d.getFileId(), java.time.Duration.ofMinutes(10));
    }

    // ---- History and notices --------------------------------------------------------------------------------------

    public void log(Meeting m, String operation, String detail) {
        MeetingLog entry = new MeetingLog();
        entry.setMeeting(m);
        entry.setOperation(operation);
        entry.setDetail(detail);
        entry.setUserId(tn.tekup.unitek.shared.security.CurrentUserHolder.get().map(CurrentUser::userId)
                .orElse(null));
        logs.save(entry);
    }

    /** Tells every participant (but the one who acts) about these meetings, in Educated and by e-mail. */
    private void invite(List<Meeting> changed, String what, String reason) {
        List<MeetingParticipant> all = participants(changed.getFirst().getId());
        UUID actor = tn.tekup.unitek.shared.security.CurrentUserHolder.get().map(CurrentUser::userId).orElse(null);
        sendInvitation(changed, all.stream().filter(p -> p.getUserId() == null || !p.getUserId().equals(actor))
                .toList(), what, reason);
    }

    /**
     * The notification and the e-mail with its calendar invitation (one event per date). A cancelled meeting sends
     * a cancellation the calendars understand.
     */
    void sendInvitation(List<Meeting> dates, List<MeetingParticipant> to, String what, String reason) {
        if (to.isEmpty()) {
            return;
        }
        Meeting first = dates.getFirst();
        boolean cancelled = first.getStatus() == MeetingStatus.CANCELLED;
        String title = what + " : " + first.getTitle();
        String body = dates.size() > 1 ? dates.size() + " réunions, à partir du " + when(first) : when(first)
                + " · " + locationOf(first);
        if (!blank(reason)) {
            body += " · " + reason.trim();
        }
        List<UUID> accounts = to.stream().map(MeetingParticipant::getUserId).filter(Objects::nonNull).toList();
        notices.notify(accounts, title, body, "Meeting", first.getId(), link(first));
        String ics = Ics.calendar(cancelled ? "CANCEL" : "REQUEST", dates.stream().map(this::event).toList());
        List<MeetingNotices.Mail> mails = new ArrayList<>();
        for (MeetingParticipant p : to) {
            String email = p.getUserId() != null ? people.emailOf(p.getUserId()).orElse(null) : p.getExternalEmail();
            if (email != null) {
                mails.add(new MeetingNotices.Mail(email, title, mailText(dates, what, reason), "reunion.ics", ics));
            }
        }
        notices.mail(mails);
    }

    private String mailText(List<Meeting> dates, String what, String reason) {
        Meeting m = dates.getFirst();
        StringBuilder text = new StringBuilder();
        text.append(what).append(" – ").append(m.getTitle()).append("\n\n");
        text.append("Type : ").append(m.getType().getCode()).append(" ").append(m.getType().getLabel()).append('\n');
        if (dates.size() > 1) {
            text.append("Dates :\n");
            dates.forEach(d -> text.append("  - ").append(when(d)).append('\n'));
        } else {
            text.append("Date : ").append(when(m)).append('\n');
        }
        text.append("Lieu : ").append(locationOf(m)).append('\n');
        if (!blank(m.getVideoLink())) {
            text.append("Lien visio : ").append(m.getVideoLink()).append('\n');
        }
        text.append("Organisateur : ").append(people.nameOf(m.getOrganizerUserId())).append('\n');
        if (!blank(m.getPurpose())) {
            text.append("\nObjet :\n").append(m.getPurpose()).append('\n');
        }
        if (!blank(reason)) {
            text.append("\nMotif : ").append(reason.trim()).append('\n');
        }
        List<AgendaItem> items = agenda.findAllByMeeting_IdOrderByPosition(m.getId());
        if (!items.isEmpty()) {
            text.append("\nOrdre du jour :\n");
            for (AgendaItem a : items) {
                text.append("  ").append(a.getPosition() + 1).append(". ").append(a.getTitle());
                if (a.getDurationMinutes() != null) {
                    text.append(" (").append(a.getDurationMinutes()).append(" min)");
                }
                text.append('\n');
            }
        }
        text.append("\nRépondez dans Educated (Réunions). L'invitation jointe s'ajoute à votre agenda.\n");
        return text.toString();
    }

    public Ics.Event event(Meeting m) {
        List<String> emails = participants(m.getId()).stream()
                .map(p -> p.getUserId() != null ? people.emailOf(p.getUserId()).orElse(null) : p.getExternalEmail())
                .filter(Objects::nonNull).toList();
        String description = (blank(m.getPurpose()) ? "" : m.getPurpose() + "\n")
                + (blank(m.getVideoLink()) ? "" : "Lien visio : " + m.getVideoLink());
        return new Ics.Event(m.getIcalUid(), m.getIcalSequence(), m.getMeetingDate(), m.getStartsAt(),
                m.getEndsAt(), m.getType().getCode() + " · " + m.getTitle(), description, locationOf(m),
                m.getVideoLink(), m.getStatus() == MeetingStatus.CANCELLED, people.nameOf(m.getOrganizerUserId()),
                people.emailOf(m.getOrganizerUserId()).orElse(null), emails);
    }

    /** "Salle B12", "Bureau du directeur", "À distance (Teams)". */
    public String locationOf(Meeting m) {
        String detail = blank(m.getLocationDetail()) ? "" : m.getLocationDetail();
        return switch (m.getLocationKind()) {
            case ROOM -> {
                RoomInfo room = m.getRoomId() == null ? null : parametrage.findRoom(m.getRoomId()).orElse(null);
                String name = room == null ? "Salle" : "Salle " + room.code();
                yield detail.isEmpty() ? name : name + " · " + detail;
            }
            case OFFICE -> detail.isEmpty() ? "Bureau" : "Bureau · " + detail;
            case LAB -> detail.isEmpty() ? "Laboratoire" : "Laboratoire · " + detail;
            case REMOTE -> detail.isEmpty() ? "À distance" : "À distance · " + detail;
        };
    }

    /** "mardi 12 janvier 2027, 09h00 – 10h30". */
    public static String when(Meeting m) {
        return DAY.format(m.getMeetingDate()) + ", " + TIME.format(m.getStartsAt()) + " – "
                + TIME.format(m.getEndsAt());
    }

    public static String link(Meeting m) {
        return "/reunions/" + m.getId();
    }

    /** Everyone with an account in the meeting: organiser, writer and participants. */
    public Set<UUID> memberIds(Meeting m) {
        Set<UUID> ids = new LinkedHashSet<>();
        ids.add(m.getOrganizerUserId());
        if (m.getWriterUserId() != null) {
            ids.add(m.getWriterUserId());
        }
        participants(m.getId()).stream().map(MeetingParticipant::getUserId).filter(Objects::nonNull)
                .forEach(ids::add);
        return ids;
    }

    static boolean blank(String text) {
        return text == null || text.isBlank();
    }

    static String trim(String text) {
        return blank(text) ? null : text.trim();
    }

    static <T> List<T> orEmpty(Collection<T> list) {
        return list == null ? List.of() : List.copyOf(list);
    }
}
