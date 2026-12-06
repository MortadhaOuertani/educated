package tn.tekup.unitek.stages.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;
import tn.tekup.unitek.stages.domain.Defense;
import tn.tekup.unitek.stages.domain.DefenseRepository;
import tn.tekup.unitek.stages.domain.DefenseSession;
import tn.tekup.unitek.stages.domain.DefenseSessionRepository;
import tn.tekup.unitek.stages.domain.DefenseStatus;
import tn.tekup.unitek.stages.domain.Internship;
import tn.tekup.unitek.stages.domain.InternshipStatus;
import tn.tekup.unitek.stages.domain.Jury;
import tn.tekup.unitek.stages.domain.JuryMember;
import tn.tekup.unitek.stages.domain.JuryRepository;
import tn.tekup.unitek.stages.domain.JuryRole;
import tn.tekup.unitek.stages.domain.DefenseMention;
import tn.tekup.unitek.stages.domain.DefenseMentionRepository;

/** Defense sessions, juries, the planning of defenses, their grades and publication. */
@Service
@Transactional
public class DefenseService {

    private static final BigDecimal TWENTY = BigDecimal.valueOf(20);
    private static final BigDecimal TEN = BigDecimal.TEN;

    public record SessionData(String name, UUID academicYearId, LocalDate startDate, LocalDate endDate,
            LocalDate requestsOpenFrom, LocalDate requestsOpenTo) {
    }

    public record MemberData(UUID teacherId, String externalName, JuryRole role) {
    }

    private final DefenseSessionRepository sessions;
    private final JuryRepository juries;
    private final DefenseRepository defenses;
    private final InternshipService internships;
    private final ParametrageDirectory parametrage;
    private final DefenseMentionRepository mentions;

    public DefenseService(DefenseSessionRepository sessions, JuryRepository juries, DefenseRepository defenses,
            InternshipService internships, ParametrageDirectory parametrage, DefenseMentionRepository mentions) {
        this.mentions = mentions;
        this.sessions = sessions;
        this.juries = juries;
        this.defenses = defenses;
        this.internships = internships;
        this.parametrage = parametrage;
    }

    @Transactional(readOnly = true)
    public List<DefenseSession> sessions() {
        return sessions.findAllByOrderByStartDateDesc();
    }

    public DefenseSession createSession(SessionData data) {
        return sessions.save(applySession(new DefenseSession(), data));
    }

    public DefenseSession updateSession(UUID id, SessionData data) {
        DefenseSession session = sessions.findById(id).orElseThrow(() -> new NotFoundException("DefenseSession", id));
        return applySession(session, data);
    }

    private DefenseSession applySession(DefenseSession session, SessionData data) {
        if (parametrage.findAcademicYear(data.academicYearId()).isEmpty()) {
            throw new NotFoundException("AcademicYear", data.academicYearId());
        }
        if (data.endDate().isBefore(data.startDate())) {
            throw new BusinessRuleException("defenseSession.dates", "The session must end after it starts.");
        }
        session.setName(data.name());
        session.setAcademicYearId(data.academicYearId());
        session.setStartDate(data.startDate());
        session.setEndDate(data.endDate());
        session.setRequestsOpenFrom(data.requestsOpenFrom());
        session.setRequestsOpenTo(data.requestsOpenTo());
        return session;
    }

    @Transactional(readOnly = true)
    public List<Jury> juriesOf(UUID sessionId) {
        return juries.findAllByDefenseSession_IdOrderByJuryDate(sessionId);
    }

    @Transactional(readOnly = true)
    public List<Jury> juriesWithMember(UUID teacherId) {
        return juries.findAllWithMember(teacherId);
    }

    /**
     * A jury has as many members as the office sets (usually three: president, reporter, member), exactly one
     * president, no teacher twice, and meets on one day of the session.
     */
    public Jury createJury(UUID sessionId, String code, LocalDate juryDate, UUID roomId, List<MemberData> members) {
        return juries.save(applyJury(new Jury(), sessionId, code, juryDate, roomId, members));
    }

    /** Changes the jury; its members are replaced by the given ones. */
    public Jury updateJury(UUID id, UUID sessionId, String code, LocalDate juryDate, UUID roomId,
            List<MemberData> members) {
        Jury jury = juries.findById(id).orElseThrow(() -> new NotFoundException("Jury", id));
        jury.getMembers().clear();
        juries.flush(); // the old members go before the new ones come
        return applyJury(jury, sessionId, code, juryDate, roomId, members);
    }

    private Jury applyJury(Jury jury, UUID sessionId, String code, LocalDate juryDate, UUID roomId,
            List<MemberData> members) {
        DefenseSession session = sessions.findById(sessionId)
                .orElseThrow(() -> new NotFoundException("DefenseSession", sessionId));
        if (juries.findByCode(code).filter(other -> other != jury).isPresent()) {
            throw new BusinessRuleException("jury.code", "Jury " + code + " already exists.");
        }
        if (juryDate.isBefore(session.getStartDate()) || juryDate.isAfter(session.getEndDate())) {
            throw new BusinessRuleException("jury.date", "The jury date must be within the defense session.");
        }
        long presidents = members.stream().filter(m -> m.role() == JuryRole.PRESIDENT).count();
        if (presidents != 1) {
            throw new BusinessRuleException("jury.president", "A jury needs exactly one president.");
        }
        if (members.size() < 2) {
            throw new BusinessRuleException("jury.size", "A jury has two members at least.");
        }
        long teachers = members.stream().map(MemberData::teacherId).filter(java.util.Objects::nonNull).count();
        long distinct = members.stream().map(MemberData::teacherId).filter(java.util.Objects::nonNull).distinct().count();
        if (teachers != distinct) {
            throw new BusinessRuleException("jury.twice", "A teacher sits once in a jury.");
        }
        jury.setDefenseSession(session);
        jury.setCode(code);
        jury.setJuryDate(juryDate);
        jury.setRoomId(roomId);
        for (MemberData data : members) {
            if (data.teacherId() == null && (data.externalName() == null || data.externalName().isBlank())) {
                throw new BusinessRuleException("jury.member", "Each member is a teacher or a named external member.");
            }
            JuryMember member = new JuryMember();
            member.setJury(jury);
            member.setTeacherId(data.teacherId());
            member.setExternalName(data.externalName());
            member.setRole(data.role());
            jury.getMembers().add(member);
        }
        return jury;
    }

    @Transactional(readOnly = true)
    public List<Defense> defensesOf(UUID juryId) {
        return defenses.findAllByJury_IdOrderByStartTime(juryId);
    }

    @Transactional(readOnly = true)
    public Optional<Defense> defenseOf(UUID internshipId) {
        return defenses.findByInternship_Id(internshipId);
    }

    /** Plans the defense of an authorized internship on the jury's day, without overlapping another defense. */
    public Defense schedule(UUID internshipId, UUID juryId, LocalTime startTime, LocalTime endTime) {
        Internship internship = internships.internship(internshipId);
        if (internship.getStatus() != InternshipStatus.AUTHORIZED_TO_DEFEND) {
            throw new BusinessRuleException("defense.notAuthorized", "The internship is not authorized to defend yet.");
        }
        if (defenses.findByInternship_Id(internshipId).isPresent()) {
            throw new BusinessRuleException("defense.duplicate", "This internship already has a defense.");
        }
        if (!endTime.isAfter(startTime)) {
            throw new BusinessRuleException("defense.time", "The defense must end after it starts.");
        }
        Jury jury = juries.findById(juryId).orElseThrow(() -> new NotFoundException("Jury", juryId));
        boolean overlaps = defenses.findAllByJury_IdOrderByStartTime(juryId).stream()
                .anyMatch(d -> d.getStartTime().isBefore(endTime) && d.getEndTime().isAfter(startTime));
        if (overlaps) {
            throw new BusinessRuleException("defense.overlap", "The jury already has a defense at this time.");
        }
        Defense defense = new Defense();
        defense.setInternship(internship);
        defense.setJury(jury);
        defense.setDefenseDate(jury.getJuryDate());
        defense.setStartTime(startTime);
        defense.setEndTime(endTime);
        defense.setStatus(DefenseStatus.PLANNED);
        return defenses.save(defense);
    }

    /** Moves a defense not yet published to another jury or time. */
    public Defense reschedule(UUID defenseId, UUID juryId, LocalTime startTime, LocalTime endTime) {
        Defense defense = defense(defenseId);
        if (defense.isPublished()) {
            throw new BusinessRuleException("defense.published", "A published grade cannot be changed.");
        }
        if (!endTime.isAfter(startTime)) {
            throw new BusinessRuleException("defense.time", "The defense must end after it starts.");
        }
        Jury jury = juries.findById(juryId).orElseThrow(() -> new NotFoundException("Jury", juryId));
        boolean overlaps = defenses.findAllByJury_IdOrderByStartTime(juryId).stream()
                .filter(d -> d != defense)
                .anyMatch(d -> d.getStartTime().isBefore(endTime) && d.getEndTime().isAfter(startTime));
        if (overlaps) {
            throw new BusinessRuleException("defense.overlap", "The jury already has a defense at this time.");
        }
        defense.setJury(jury);
        defense.setDefenseDate(jury.getJuryDate());
        defense.setStartTime(startTime);
        defense.setEndTime(endTime);
        return defense;
    }

    /**
     * Records the grade (out of 20) after the defense, with the mention chosen; without one, the mention whose minimum
     * the grade reaches.
     */
    public Defense recordGrade(UUID defenseId, BigDecimal grade, UUID mentionId) {
        Defense defense = defense(defenseId);
        if (defense.isPublished()) {
            throw new BusinessRuleException("defense.published", "A published grade cannot be changed.");
        }
        if (grade == null || grade.signum() < 0 || grade.compareTo(TWENTY) > 0) {
            throw new BusinessRuleException("defense.grade", "The grade must be between 0 and 20.");
        }
        defense.setGrade(grade);
        defense.setMention(mentionId != null
                ? mentions.findById(mentionId).orElseThrow(() -> new NotFoundException("DefenseMention", mentionId)).getLabel()
                : mentionFor(grade));
        if (defense.getStatus() != DefenseStatus.HELD) {
            defense.setStatus(DefenseStatus.HELD);
            internships.move(defense.getInternship(), InternshipStatus.DEFENDED, null);
        }
        return defense;
    }

    /** Hides the grade again; an internship it had validated goes back to « defended ». */
    public Defense unpublish(UUID defenseId) {
        Defense defense = defense(defenseId);
        if (!defense.isPublished()) {
            throw new BusinessRuleException("defense.notPublished", "This grade is not published.");
        }
        defense.setPublished(false);
        defense.setPublishedAt(null);
        defense.setGradeValidated(false);
        if (defense.getInternship().getStatus() == InternshipStatus.VALIDATED) {
            internships.withdrawValidation(defense.getInternship());
        }
        return defense;
    }

    /** Publishes the grade to the student; a passing grade validates the internship. */
    public Defense publish(UUID defenseId) {
        Defense defense = defense(defenseId);
        if (defense.getGrade() == null) {
            throw new BusinessRuleException("defense.noGrade", "Record the grade before publishing it.");
        }
        if (defense.isPublished()) {
            throw new BusinessRuleException("defense.published", "This grade is already published.");
        }
        defense.setGradeValidated(true);
        defense.setPublished(true);
        defense.setPublishedAt(Instant.now());
        if (defense.getGrade().compareTo(TEN) >= 0) {
            internships.move(defense.getInternship(), InternshipStatus.VALIDATED, null);
        }
        return defense;
    }

    /** The mention suggested by a grade: the one with the highest minimum the grade reaches (none below them all). */
    String mentionFor(BigDecimal grade) {
        return mentions.findAllByOrderByMinGradeDescLabelAsc().stream()
                .filter(m -> m.getMinGrade() != null && grade.compareTo(m.getMinGrade()) >= 0)
                .findFirst().map(DefenseMention::getLabel).orElse(null);
    }

    @Transactional(readOnly = true)
    public List<DefenseMention> mentions() {
        return mentions.findAllByOrderByMinGradeDescLabelAsc();
    }

    /** Creates (id null) or changes a mention; two mentions cannot have the same wording. */
    public DefenseMention saveMention(UUID id, String label, BigDecimal minGrade) {
        mentions.findByLabelIgnoreCase(label).filter(other -> !other.getId().equals(id)).ifPresent(other -> {
            throw new BusinessRuleException("defenseMention.label", "Another mention has this name.");
        });
        DefenseMention mention = id == null ? new DefenseMention()
                : mentions.findById(id).orElseThrow(() -> new NotFoundException("DefenseMention", id));
        mention.setLabel(label);
        mention.setMinGrade(minGrade);
        return mentions.save(mention);
    }

    private Defense defense(UUID id) {
        return defenses.findById(id).orElseThrow(() -> new NotFoundException("Defense", id));
    }
}
