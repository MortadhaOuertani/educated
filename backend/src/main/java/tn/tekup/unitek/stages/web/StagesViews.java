package tn.tekup.unitek.stages.web;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.pedagogie.api.TeacherInfo;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;
import tn.tekup.unitek.scolarite.api.StudentDirectory;
import tn.tekup.unitek.scolarite.api.StudentInfo;
import tn.tekup.unitek.shared.domain.Address;
import tn.tekup.unitek.shared.domain.LocalizedText;
import tn.tekup.unitek.stages.domain.Company;
import tn.tekup.unitek.stages.domain.CompanySupervisor;
import tn.tekup.unitek.stages.domain.Defense;
import tn.tekup.unitek.stages.domain.DefenseSession;
import tn.tekup.unitek.stages.domain.Internship;
import tn.tekup.unitek.stages.domain.InternshipCampaign;
import tn.tekup.unitek.stages.domain.DefenseMention;
import tn.tekup.unitek.stages.domain.InternshipNature;
import tn.tekup.unitek.stages.domain.Jury;
import tn.tekup.unitek.stages.service.DefenseService;

/** Builds the JSON views of the internship module, with student and teacher names. */
@Component
class StagesViews {

    record NatureDto(UUID id, Long recordNumber, String code, LocalizedText label, boolean requiresDefense, Integer minWeeks,
            boolean requiresReport, boolean requiresCertificate) {
        static NatureDto from(InternshipNature n) {
            return new NatureDto(n.getId(), n.getRecordNumber(), n.getCode(), n.getLabel(), n.isRequiresDefense(), n.getMinWeeks(),
                    n.isRequiresReport(), n.isRequiresCertificate());
        }
    }

    record MentionDto(UUID id, Long recordNumber, String label, BigDecimal minGrade) {
        static MentionDto from(DefenseMention m) {
            return new MentionDto(m.getId(), m.getRecordNumber(), m.getLabel(), m.getMinGrade());
        }
    }

    record CompanyDto(UUID id, Long recordNumber, String name, String sector, String email, String phone, Address address,
            boolean partner, boolean active) {
        static CompanyDto from(Company c) {
            return new CompanyDto(c.getId(), c.getRecordNumber(), c.getName(), c.getSector(), c.getEmail(), c.getPhone(), c.getAddress(),
                    c.isPartner(), c.isActive());
        }
    }

    record SessionDto(UUID id, Long recordNumber, String name, UUID academicYearId, LocalDate startDate, LocalDate endDate,
            LocalDate requestsOpenFrom, LocalDate requestsOpenTo) {
        static SessionDto from(DefenseSession s) {
            return new SessionDto(s.getId(), s.getRecordNumber(), s.getName(), s.getAcademicYearId(), s.getStartDate(), s.getEndDate(),
                    s.getRequestsOpenFrom(), s.getRequestsOpenTo());
        }
    }

    record DocumentDto(UUID id, Long recordNumber, String documentType, UUID fileId, Instant createdAt) {
    }

    record HistoryDto(String fromStatus, String toStatus, String comment, Instant at) {
    }

    record DefenseDto(UUID id, Long recordNumber, UUID internshipId, String internshipTitle, String studentName, UUID juryId,
            String juryCode, LocalDate date, LocalTime startTime, LocalTime endTime, String status, BigDecimal grade,
            String mention, boolean published) {
    }

    record SupervisorDto(String firstName, String lastName, String position, String email, String phone) {
    }

    record InternshipDto(UUID id, Long recordNumber, String referenceNumber, String title, String objectives, LocalDate startDate,
            LocalDate endDate, String status, String natureCode, LocalizedText nature, UUID companyId,
            String companyName, String companySupervisor, UUID studentId, String matricule, String studentName,
            UUID academicSupervisorId, String academicSupervisorName, String refusalReason, UUID requestedSessionId,
            List<DocumentDto> documents, List<HistoryDto> history, DefenseDto defense, UUID natureId,
            boolean requiresDefense, UUID campaignId, String campaignName, Integer yearNumber,
            UUID followUpTeacherId, String followUpTeacherName, Instant authorizationRequestedAt,
            SupervisorDto supervisor, UUID academicYearId) {
    }

    record CampaignDto(UUID id, Long recordNumber, String name, UUID academicYearId, int yearNumber, UUID natureId,
            String natureCode, LocalizedText nature, LocalDate opensOn, LocalDate closesOn, String state, long requests) {
    }

    record MemberDto(UUID teacherId, String name, String role) {
    }

    record JuryDto(UUID id, Long recordNumber, String code, LocalDate juryDate, UUID roomId, UUID defenseSessionId,
            List<MemberDto> members, List<DefenseDto> defenses) {
    }

    private final StudentDirectory students;
    private final TeachingDirectory teaching;
    private final DefenseService defenses;

    StagesViews(StudentDirectory students, TeachingDirectory teaching, DefenseService defenses) {
        this.students = students;
        this.teaching = teaching;
        this.defenses = defenses;
    }

    /** Students only see the defense grade once it is published. */
    InternshipDto internship(Internship i, boolean forStudent) {
        Optional<StudentInfo> student = students.findStudent(i.getStudentId());
        CompanySupervisor supervisor = i.getCompanySupervisor();
        DefenseDto defense = defenses.defenseOf(i.getId()).map(d -> defense(d, forStudent)).orElse(null);
        return new InternshipDto(i.getId(), i.getRecordNumber(), i.getReferenceNumber(), i.getTitle(), i.getObjectives(), i.getStartDate(),
                i.getEndDate(), i.getStatus().name(), i.getNature().getCode(), i.getNature().getLabel(),
                i.getCompany().getId(), i.getCompany().getName(),
                supervisor == null ? null : (supervisor.getFirstName() + " " + supervisor.getLastName()).trim(),
                i.getStudentId(), student.map(StudentInfo::matricule).orElse(null),
                student.map(StudentInfo::fullName).orElse(null), i.getAcademicSupervisorId(),
                teacherName(i.getAcademicSupervisorId()), i.getRefusalReason(),
                i.getRequestedSession() == null ? null : i.getRequestedSession().getId(),
                i.getDocuments().stream().map(d -> new DocumentDto(d.getId(), d.getRecordNumber(), d.getDocumentType().name(),
                        d.getFileId(), d.getCreatedAt())).toList(),
                i.getStatusChanges().stream()
                        .sorted(Comparator.comparing(c -> c.getCreatedAt() == null ? Instant.now() : c.getCreatedAt()))
                        .map(c -> new HistoryDto(c.getFromStatus() == null ? null : c.getFromStatus().name(),
                                c.getToStatus().name(), c.getComment(), c.getCreatedAt()))
                        .toList(),
                defense, i.getNature().getId(), i.getNature().isRequiresDefense(),
                i.getCampaign() == null ? null : i.getCampaign().getId(),
                i.getCampaign() == null ? null : i.getCampaign().getName(),
                i.getCampaign() == null ? null : i.getCampaign().getYearNumber(),
                i.getFollowUpTeacherId(), teacherName(i.getFollowUpTeacherId()), i.getAuthorizationRequestedAt(),
                supervisor == null ? null : new SupervisorDto(supervisor.getFirstName(), supervisor.getLastName(),
                        supervisor.getPosition(), supervisor.getEmail(), supervisor.getPhone()),
                i.getAcademicYearId());
    }

    /** A request session; state is UPCOMING, OPEN or CLOSED today. */
    CampaignDto campaign(InternshipCampaign c, long requests) {
        LocalDate today = LocalDate.now();
        String state = today.isBefore(c.getOpensOn()) ? "UPCOMING" : today.isAfter(c.getClosesOn()) ? "CLOSED" : "OPEN";
        return new CampaignDto(c.getId(), c.getRecordNumber(), c.getName(), c.getAcademicYearId(), c.getYearNumber(),
                c.getNature().getId(), c.getNature().getCode(), c.getNature().getLabel(), c.getOpensOn(),
                c.getClosesOn(), state, requests);
    }

    DefenseDto defense(Defense d, boolean forStudent) {
        boolean showGrade = !forStudent || d.isPublished();
        return new DefenseDto(d.getId(), d.getRecordNumber(), d.getInternship().getId(), d.getInternship().getTitle(),
                students.findStudent(d.getInternship().getStudentId()).map(StudentInfo::fullName).orElse(null),
                d.getJury().getId(), d.getJury().getCode(), d.getDefenseDate(), d.getStartTime(), d.getEndTime(),
                d.getStatus().name(), showGrade ? d.getGrade() : null,
                showGrade ? d.getMention() : null, d.isPublished());
    }

    JuryDto jury(Jury j) {
        List<MemberDto> members = j.getMembers().stream()
                .map(m -> new MemberDto(m.getTeacherId(),
                        m.getTeacherId() != null ? teacherName(m.getTeacherId()) : m.getExternalName(),
                        m.getRole().name()))
                .toList();
        List<DefenseDto> planned = defenses.defensesOf(j.getId()).stream().map(d -> defense(d, false)).toList();
        return new JuryDto(j.getId(), j.getRecordNumber(), j.getCode(), j.getJuryDate(), j.getRoomId(), j.getDefenseSession().getId(),
                members, planned);
    }

    private String teacherName(UUID teacherId) {
        return teacherId == null ? null : teaching.findTeacher(teacherId).map(TeacherInfo::fullName).orElse(null);
    }
}
