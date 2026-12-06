package tn.tekup.unitek.stages.service;

import tn.tekup.unitek.shared.domain.LocalizedText;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.parametrage.api.AcademicYearInfo;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;
import tn.tekup.unitek.shared.domain.Address;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;
import tn.tekup.unitek.scolarite.api.EnrollmentInfo;
import tn.tekup.unitek.scolarite.api.StudentDirectory;
import tn.tekup.unitek.pedagogie.api.TeacherPayTerms;
import tn.tekup.unitek.stages.api.InternshipAuthorizationRequested;
import tn.tekup.unitek.stages.api.InternshipStatusChanged;
import tn.tekup.unitek.stages.api.InternshipsAssigned;
import tn.tekup.unitek.stages.domain.InternshipCampaign;
import tn.tekup.unitek.stages.domain.InternshipCampaignRepository;
import tn.tekup.unitek.stages.domain.Company;
import tn.tekup.unitek.stages.domain.CompanyRepository;
import tn.tekup.unitek.stages.domain.CompanySupervisor;
import tn.tekup.unitek.stages.domain.DefenseSession;
import tn.tekup.unitek.stages.domain.DefenseSessionRepository;
import tn.tekup.unitek.stages.domain.Internship;
import tn.tekup.unitek.stages.domain.InternshipDocument;
import tn.tekup.unitek.stages.domain.InternshipDocumentType;
import tn.tekup.unitek.stages.domain.InternshipNature;
import tn.tekup.unitek.stages.domain.InternshipNatureRepository;
import tn.tekup.unitek.stages.domain.InternshipRepository;
import tn.tekup.unitek.stages.domain.InternshipStatus;
import tn.tekup.unitek.stages.domain.InternshipStatusChange;
import tn.tekup.unitek.shared.events.WorkSubmitted;
import tn.tekup.unitek.shared.tenant.TenantContext;

/**
 * The internship timeline. The student declares it during a request session of their niveau (PENDING_APPROVAL);
 * once the session is closed the internship office hands the requests to permanent teachers, who approve or refuse
 * them (the office can too). For a PFE the student then asks their academic supervisor for the authorization
 * (AUTHORIZED_BY_SUPERVISOR), requests a defense in a session (DEFENSE_REQUESTED), the office authorizes it
 * (AUTHORIZED_TO_DEFEND), the jury grades it (DEFENDED) and the grade is published (VALIDATED).
 */
@Service
@Transactional
public class InternshipService {

    private static final Map<InternshipStatus, Set<InternshipStatus>> NEXT = Map.of(
            InternshipStatus.PENDING_APPROVAL, Set.of(InternshipStatus.APPROVED, InternshipStatus.REFUSED),
            InternshipStatus.APPROVED, Set.of(InternshipStatus.AUTHORIZED_BY_SUPERVISOR, InternshipStatus.VALIDATED),
            InternshipStatus.AUTHORIZED_BY_SUPERVISOR, Set.of(InternshipStatus.DEFENSE_REQUESTED),
            InternshipStatus.DEFENSE_REQUESTED, Set.of(InternshipStatus.AUTHORIZED_TO_DEFEND),
            InternshipStatus.AUTHORIZED_TO_DEFEND, Set.of(InternshipStatus.DEFENDED),
            InternshipStatus.DEFENDED, Set.of(InternshipStatus.VALIDATED),
            InternshipStatus.REFUSED, Set.of(),
            InternshipStatus.VALIDATED, Set.of());

    public record CompanyData(String name, String sector, String email, String phone, Address address) {
    }

    public record SupervisorData(String firstName, String lastName, String position, String email, String phone) {
    }

    /** academicSupervisorId: the teacher (permanent or vacataire) the student chose; required for a PFE. */
    public record InternshipData(UUID natureId, UUID companyId, CompanyData newCompany, SupervisorData supervisor,
            String title, String objectives, LocalDate startDate, LocalDate endDate, UUID academicSupervisorId) {
    }

    public record CampaignData(String name, UUID academicYearId, int yearNumber, UUID natureId, LocalDate opensOn,
            LocalDate closesOn) {
    }

    private final InternshipRepository internships;
    private final InternshipNatureRepository natures;
    private final InternshipCampaignRepository campaigns;
    private final StudentDirectory students;
    private final CompanyRepository companies;
    private final DefenseSessionRepository sessions;
    private final ParametrageDirectory parametrage;
    private final TeachingDirectory teaching;
    private final CurrentUserProvider currentUserProvider;
    private final ApplicationEventPublisher events;

    public InternshipService(InternshipRepository internships, InternshipNatureRepository natures,
            InternshipCampaignRepository campaigns, StudentDirectory students,
            CompanyRepository companies, DefenseSessionRepository sessions, ParametrageDirectory parametrage,
            TeachingDirectory teaching, CurrentUserProvider currentUserProvider, ApplicationEventPublisher events) {
        this.internships = internships;
        this.natures = natures;
        this.campaigns = campaigns;
        this.students = students;
        this.companies = companies;
        this.sessions = sessions;
        this.parametrage = parametrage;
        this.teaching = teaching;
        this.currentUserProvider = currentUserProvider;
        this.events = events;
    }

    /** Creates (id null) or changes a kind of internship. */
    public InternshipNature saveNature(UUID id, String code, String label, boolean requiresDefense, Integer minWeeks,
            boolean requiresReport, boolean requiresCertificate) {
        natures.findByCode(code).filter(other -> !other.getId().equals(id)).ifPresent(other -> {
            throw new BusinessRuleException("internshipNature.code", "Another kind of internship has this code.");
        });
        InternshipNature nature = id == null ? new InternshipNature()
                : natures.findById(id).orElseThrow(() -> new NotFoundException("InternshipNature", id));
        nature.setCode(code);
        LocalizedText before = nature.getLabel();
        nature.setLabel(before == null ? LocalizedText.of(label) : new LocalizedText(label, before.en(), before.ar()));
        nature.setRequiresDefense(requiresDefense);
        nature.setMinWeeks(minWeeks);
        nature.setRequiresReport(requiresReport);
        nature.setRequiresCertificate(requiresCertificate);
        return natures.save(nature);
    }

    @Transactional(readOnly = true)
    public List<InternshipNature> natures() {
        return natures.findAllByOrderByCode();
    }

    @Transactional(readOnly = true)
    public List<Company> companies() {
        return companies.findAllByActiveTrueOrderByName();
    }

    public Company createCompany(CompanyData data, boolean partner) {
        Company company = applyCompany(new Company(), data, partner);
        company.setActive(true);
        return companies.save(company);
    }

    public Company updateCompany(UUID id, CompanyData data, boolean partner) {
        return applyCompany(companies.findById(id).orElseThrow(() -> new NotFoundException("Company", id)), data,
                partner);
    }

    private Company applyCompany(Company company, CompanyData data, boolean partner) {
        if (data.name() == null || data.name().isBlank()) {
            throw new BusinessRuleException("company.name", "The company name is required.");
        }
        company.setName(data.name().trim());
        company.setSector(data.sector());
        company.setEmail(data.email());
        company.setPhone(data.phone());
        company.setAddress(data.address());
        company.setPartner(partner);
        return company;
    }

    @Transactional(readOnly = true)
    public Internship internship(UUID id) {
        return internships.findById(id).orElseThrow(() -> new NotFoundException("Internship", id));
    }

    @Transactional(readOnly = true)
    public List<Internship> list(InternshipStatus status) {
        return status == null ? internships.findAllByOrderByCreatedAtDesc() : internships.findAllByStatusOrderByCreatedAt(status);
    }

    @Transactional(readOnly = true)
    public List<Internship> internshipsOf(UUID studentId) {
        return internships.findAllByStudentIdOrderByCreatedAtDesc(studentId);
    }

    @Transactional(readOnly = true)
    public List<Internship> supervisedBy(UUID teacherId) {
        return internships.findAllByAcademicSupervisorIdOrderByCreatedAtDesc(teacherId);
    }

    // ---- Request sessions (campagnes)

    /** Creates (id null) or changes a request session. */
    public InternshipCampaign saveCampaign(UUID id, CampaignData data) {
        if (data.name() == null || data.name().isBlank()) {
            throw new BusinessRuleException("internshipCampaign.name", "Give the session a name.");
        }
        if (data.yearNumber() < 1 || data.yearNumber() > 5) {
            throw new BusinessRuleException("internshipCampaign.year", "The niveau is a year from 1 to 5.");
        }
        if (data.closesOn().isBefore(data.opensOn())) {
            throw new BusinessRuleException("internshipCampaign.dates", "The session must close after it opens.");
        }
        InternshipCampaign campaign = id == null ? new InternshipCampaign()
                : campaigns.findById(id).orElseThrow(() -> new NotFoundException("InternshipCampaign", id));
        campaign.setName(data.name().trim());
        campaign.setAcademicYearId(data.academicYearId());
        campaign.setYearNumber(data.yearNumber());
        campaign.setNature(natures.findById(data.natureId())
                .orElseThrow(() -> new NotFoundException("InternshipNature", data.natureId())));
        campaign.setOpensOn(data.opensOn());
        campaign.setClosesOn(data.closesOn());
        return campaigns.save(campaign);
    }

    @Transactional(readOnly = true)
    public List<InternshipCampaign> campaigns() {
        return campaigns.findAllByOrderByOpensOnDesc();
    }

    /** The niveau of a study level: the year in its code (ING-2 and ING-4-J-SDIA give 2 and 4), else 0. */
    public static int yearNumberOf(String levelCode) {
        if (levelCode == null) {
            return 0;
        }
        for (String part : levelCode.split("-")) {
            if (part.matches("[1-9]")) {
                return Integer.parseInt(part);
            }
        }
        return 0;
    }

    /** The niveau (1 to 5) of the student this year, or 0 when they are not enrolled. */
    @Transactional(readOnly = true)
    public int yearNumberOfStudent(UUID studentId) {
        return students.currentEnrollment(studentId).map(EnrollmentInfo::studyLevelId)
                .flatMap(parametrage::studyLevelCode).map(InternshipService::yearNumberOf).orElse(0);
    }

    /** The request sessions open today for the student's niveau. */
    @Transactional(readOnly = true)
    public List<InternshipCampaign> openCampaignsFor(UUID studentId) {
        AcademicYearInfo year = parametrage.currentAcademicYear().orElse(null);
        int niveau = yearNumberOfStudent(studentId);
        if (year == null || niveau == 0) {
            return List.of();
        }
        LocalDate today = LocalDate.now();
        return campaigns.findAllByAcademicYearIdAndYearNumber(year.id(), niveau).stream()
                .filter(c -> c.isOpenOn(today)).toList();
    }

    // ---- Declaration and changes

    /** The student declares an internship, during an open request session of their niveau for that kind. */
    public Internship declare(UUID studentId, InternshipData data) {
        InternshipCampaign campaign = openCampaignsFor(studentId).stream()
                .filter(c -> c.getNature().getId().equals(data.natureId())).findFirst()
                .orElseThrow(() -> new BusinessRuleException("internship.noCampaign",
                        "No request session is open for this internship and your niveau."));
        requireSupervisorChoice(campaign.getNature(), data);
        return declareIn(studentId, data, campaign);
    }

    /** Records a declaration in a request session (null: recorded by the office, outside any session). */
    public Internship declareIn(UUID studentId, InternshipData data, InternshipCampaign campaign) {
        AcademicYearInfo year = parametrage.currentAcademicYear()
                .orElseThrow(() -> new BusinessRuleException("internship.noYear", "No academic year is open."));
        InternshipNature nature = natures.findById(data.natureId())
                .orElseThrow(() -> new NotFoundException("InternshipNature", data.natureId()));
        boolean alreadyDeclared = internships.findAllByStudentIdAndAcademicYearIdAndNature_Id(studentId, year.id(),
                nature.getId()).stream().anyMatch(i -> i.getStatus() != InternshipStatus.REFUSED);
        if (alreadyDeclared) {
            throw new BusinessRuleException("internship.duplicate", "You already declared this internship this year.");
        }
        Internship internship = new Internship();
        internship.setStudentId(studentId);
        internship.setAcademicYearId(year.id());
        internship.setReferenceNumber("STG-" + year.code().substring(0, 4) + "-"
                + String.format("%05d", internships.countByAcademicYearId(year.id()) + 1));
        internship.setNature(nature);
        internship.setCampaign(campaign);
        applyDetails(internship, data);
        internship.setStatus(InternshipStatus.PENDING_APPROVAL);
        internship.getStatusChanges().add(change(internship, null, InternshipStatus.PENDING_APPROVAL, null));
        internship = internships.save(internship);
        events.publishEvent(new WorkSubmitted(TenantContext.requireEstablishment(), "Internship", internship.getId()));
        return internship;
    }

    /** The student changes their request while nobody has approved or refused it yet (its kind stays). */
    public Internship updateByStudent(Internship internship, InternshipData data) {
        if (internship.getStatus() != InternshipStatus.PENDING_APPROVAL) {
            throw new BusinessRuleException("internship.locked",
                    "The internship was already handled: it can no longer be changed.");
        }
        requireSupervisorChoice(internship.getNature(), data);
        return applyDetails(internship, data);
    }

    /** A student declaring a PFE (an internship with a defense) chooses their academic supervisor. */
    private static void requireSupervisorChoice(InternshipNature nature, InternshipData data) {
        if (nature.isRequiresDefense() && data.academicSupervisorId() == null) {
            throw new BusinessRuleException("internship.supervisorRequired",
                    "Choose your academic supervisor for this internship.");
        }
    }

    /** The internship office corrects an internship (its kind too) until it is validated. */
    public Internship updateByOffice(UUID id, InternshipData data) {
        Internship internship = internship(id);
        if (internship.getStatus() == InternshipStatus.VALIDATED) {
            throw new BusinessRuleException("internship.locked", "A validated internship can no longer be changed.");
        }
        if (data.natureId() != null && !data.natureId().equals(internship.getNature().getId())) {
            internship.setNature(natures.findById(data.natureId())
                    .orElseThrow(() -> new NotFoundException("InternshipNature", data.natureId())));
        }
        return applyDetails(internship, data);
    }

    /** Subject, dates (at least the kind's minimum duration), company, company supervisor, academic supervisor. */
    private Internship applyDetails(Internship internship, InternshipData data) {
        InternshipNature nature = internship.getNature();
        if (data.title() == null || data.title().isBlank()) {
            throw new BusinessRuleException("internship.title", "Give the subject of the internship.");
        }
        if (data.startDate() == null || data.endDate() == null || !data.endDate().isAfter(data.startDate())) {
            throw new BusinessRuleException("internship.dates", "The internship must end after it starts.");
        }
        long weeks = ChronoUnit.WEEKS.between(data.startDate(), data.endDate().plusDays(1));
        if (nature.getMinWeeks() != null && weeks < nature.getMinWeeks()) {
            throw new BusinessRuleException("internship.duration",
                    "This internship must last at least " + nature.getMinWeeks() + " weeks.");
        }
        UUID academic = data.academicSupervisorId() != null ? data.academicSupervisorId()
                : internship.getAcademicSupervisorId();
        if (academic != null && teaching.findTeacher(academic).isEmpty()) {
            throw new NotFoundException("Teacher", academic);
        }
        Company company = data.companyId() != null
                ? companies.findById(data.companyId()).orElseThrow(() -> new NotFoundException("Company", data.companyId()))
                : data.newCompany() != null && data.newCompany().name() != null && !data.newCompany().name().isBlank()
                        ? createCompany(data.newCompany(), false)
                        : internship.getCompany();
        if (company == null) {
            throw new BusinessRuleException("company.name", "Choose the company or give its name.");
        }
        boolean companyChanged = internship.getCompany() != company;
        internship.setCompany(company);
        internship.setTitle(data.title().trim());
        internship.setObjectives(data.objectives());
        internship.setStartDate(data.startDate());
        internship.setEndDate(data.endDate());
        internship.setAcademicSupervisorId(academic);
        SupervisorData s = data.supervisor();
        if (s != null && s.lastName() != null && !s.lastName().isBlank()) {
            CompanySupervisor supervisor = internship.getCompanySupervisor();
            if (supervisor == null || companyChanged) {
                supervisor = new CompanySupervisor();
                supervisor.setCompany(company);
                company.getSupervisors().add(supervisor);
                internship.setCompanySupervisor(supervisor);
            }
            supervisor.setFirstName(s.firstName() == null ? "" : s.firstName().trim());
            supervisor.setLastName(s.lastName().trim());
            supervisor.setPosition(s.position());
            supervisor.setEmail(s.email());
            supervisor.setPhone(s.phone());
        } else if (companyChanged) {
            internship.setCompanySupervisor(null);
        }
        return internship;
    }

    // ---- Approval

    /**
     * The internship office approves the internship; the academic supervisor is the one given, else the one the
     * student chose, else the teacher the request was handed to.
     */
    public Internship approve(UUID id, UUID academicSupervisorId) {
        Internship internship = internship(id);
        UUID supervisor = academicSupervisorId != null ? academicSupervisorId
                : internship.getAcademicSupervisorId() != null ? internship.getAcademicSupervisorId()
                        : internship.getFollowUpTeacherId();
        if (supervisor == null || teaching.findTeacher(supervisor).isEmpty()) {
            throw new BusinessRuleException("internship.supervisorRequired", "Choose the academic supervisor.");
        }
        internship.setAcademicSupervisorId(supervisor);
        move(internship, InternshipStatus.APPROVED, null);
        internship.setApprovedAt(Instant.now());
        internship.setApprovedByUserId(currentUserProvider.require().userId());
        return internship;
    }

    /** The teacher the request was handed to approves it (they supervise it unless the student chose someone). */
    public Internship approveAsTeacher(Internship internship, UUID teacherId) {
        requireFollowUp(internship, teacherId);
        return approve(internship.getId(), null);
    }

    public Internship refuseAsTeacher(Internship internship, UUID teacherId, String reason) {
        requireFollowUp(internship, teacherId);
        return refuse(internship.getId(), reason);
    }

    private static void requireFollowUp(Internship internship, UUID teacherId) {
        if (!teacherId.equals(internship.getFollowUpTeacherId())) {
            throw new NotFoundException("Internship", internship.getId());
        }
    }

    /**
     * Hands requests waiting for approval to permanent teachers, once their request session is closed: with one
     * teacher they all go to them, with several they are shared out in turn (150 requests on 25 teachers, 6 each).
     * Each teacher is notified with their number of requests.
     */
    public List<Internship> assign(List<UUID> internshipIds, List<UUID> teacherIds) {
        if (internshipIds == null || internshipIds.isEmpty() || teacherIds == null || teacherIds.isEmpty()) {
            throw new BusinessRuleException("internship.assignEmpty", "Choose the requests and the teachers.");
        }
        List<UUID> teachers = teacherIds.stream().distinct().toList();
        for (UUID teacherId : teachers) {
            boolean permanent = teaching.payTermsOf(teacherId).map(TeacherPayTerms::permanent)
                    .orElseThrow(() -> new NotFoundException("Teacher", teacherId));
            if (!permanent) {
                throw new BusinessRuleException("internship.notPermanent",
                        "Requests are handed to permanent teachers only.");
            }
        }
        LocalDate today = LocalDate.now();
        List<Internship> list = new ArrayList<>();
        for (UUID id : internshipIds.stream().distinct().toList()) {
            Internship internship = internship(id);
            if (internship.getStatus() != InternshipStatus.PENDING_APPROVAL) {
                throw new BusinessRuleException("internship.assignStatus",
                        "Only requests waiting for approval are handed to a teacher.");
            }
            if (internship.getCampaign() != null && !today.isAfter(internship.getCampaign().getClosesOn())) {
                throw new BusinessRuleException("internship.campaignOpen",
                        "Wait until the request session is closed before handing its requests out.");
            }
            list.add(internship);
        }
        Map<UUID, Integer> counts = new LinkedHashMap<>();
        Instant now = Instant.now();
        for (int i = 0; i < list.size(); i++) {
            UUID teacherId = teachers.get(i % teachers.size());
            list.get(i).setFollowUpTeacherId(teacherId);
            list.get(i).setFollowUpAssignedAt(now);
            counts.merge(teacherId, 1, Integer::sum);
        }
        UUID establishmentId = TenantContext.requireEstablishment();
        counts.forEach((teacherId, count) -> events.publishEvent(new InternshipsAssigned(establishmentId, teacherId,
                count)));
        return list;
    }

    /** The office takes a request back from its teacher. */
    public Internship unassign(UUID id) {
        Internship internship = internship(id);
        internship.setFollowUpTeacherId(null);
        internship.setFollowUpAssignedAt(null);
        return internship;
    }

    /**
     * The office sets any status (a correction): kept in the history with its comment, the student is notified.
     * A refusal needs its reason.
     */
    public Internship forceStatus(UUID id, InternshipStatus status, String comment) {
        Internship internship = internship(id);
        if (status == InternshipStatus.REFUSED && (comment == null || comment.isBlank())) {
            throw new BusinessRuleException("internship.reason", "Give a reason when refusing an internship.");
        }
        InternshipStatus from = internship.getStatus();
        if (from == status) {
            return internship;
        }
        if (status == InternshipStatus.VALIDATED) {
            requireDocuments(internship);
        }
        if (status == InternshipStatus.REFUSED) {
            internship.setRefusalReason(comment);
        }
        internship.setStatus(status);
        internship.getStatusChanges().add(change(internship, from, status, comment));
        events.publishEvent(new InternshipStatusChanged(internship.getEstablishmentId(), internship.getId(),
                internship.getStudentId(), internship.getAcademicSupervisorId(), status.name(), comment));
        return internship;
    }

    @Transactional(readOnly = true)
    public List<Internship> assignedTo(UUID teacherId) {
        return internships.findAllByFollowUpTeacherIdOrderByCreatedAtDesc(teacherId);
    }

    public Internship refuse(UUID id, String reason) {
        if (reason == null || reason.isBlank()) {
            throw new BusinessRuleException("internship.reason", "Give a reason when refusing an internship.");
        }
        Internship internship = internship(id);
        move(internship, InternshipStatus.REFUSED, reason);
        internship.setRefusalReason(reason);
        return internship;
    }

    public Internship addDocument(Internship internship, InternshipDocumentType type, UUID fileId) {
        if (internship.getStatus() == InternshipStatus.REFUSED || internship.getStatus() == InternshipStatus.VALIDATED) {
            throw new BusinessRuleException("internship.closed", "Documents can no longer be added.");
        }
        // One report and one certificate: a new upload replaces the previous one.
        if (type == InternshipDocumentType.REPORT || type == InternshipDocumentType.CERTIFICATE) {
            internship.getDocuments().removeIf(d -> d.getDocumentType() == type);
        }
        InternshipDocument document = new InternshipDocument();
        document.setInternship(internship);
        document.setDocumentType(type);
        document.setFileId(fileId);
        internship.getDocuments().add(document);
        return internship;
    }

    /** The office removes a document (a wrong file), until the internship is validated. */
    public Internship removeDocument(UUID internshipId, UUID documentId) {
        Internship internship = internship(internshipId);
        if (internship.getStatus() == InternshipStatus.VALIDATED) {
            throw new BusinessRuleException("internship.closed", "Documents can no longer be changed.");
        }
        if (!internship.getDocuments().removeIf(d -> d.getId().equals(documentId))) {
            throw new NotFoundException("InternshipDocument", documentId);
        }
        return internship;
    }

    /** The file of one of the internship's documents. */
    @Transactional(readOnly = true)
    public UUID documentFile(UUID internshipId, UUID documentId) {
        return internship(internshipId).getDocuments().stream().filter(d -> d.getId().equals(documentId)).findFirst()
                .map(InternshipDocument::getFileId)
                .orElseThrow(() -> new NotFoundException("InternshipDocument", documentId));
    }

    /**
     * The office validates an approved internship without a defense (initiation, été…), once the student uploaded
     * the documents its kind asks for. A PFE is validated by publishing its defense grade.
     */
    public Internship validate(UUID id) {
        Internship internship = internship(id);
        if (internship.getNature().isRequiresDefense()) {
            throw new BusinessRuleException("internship.transition",
                    "This internship is validated by publishing its defense grade.");
        }
        move(internship, InternshipStatus.VALIDATED, null);
        return internship;
    }

    /** An internship is validated only with the documents its kind asks for (certificate, report). */
    private static void requireDocuments(Internship internship) {
        InternshipNature nature = internship.getNature();
        boolean report = has(internship, InternshipDocumentType.REPORT);
        boolean certificate = has(internship, InternshipDocumentType.CERTIFICATE);
        if (nature.isRequiresCertificate() && !certificate) {
            throw new BusinessRuleException("internship.certificateMissing",
                    "The internship certificate must be uploaded before the internship is validated.");
        }
        if (nature.isRequiresReport() && !report) {
            throw new BusinessRuleException("internship.validationReportMissing",
                    "The report must be uploaded before the internship is validated.");
        }
    }

    private static boolean has(Internship internship, InternshipDocumentType type) {
        return internship.getDocuments().stream().anyMatch(d -> d.getDocumentType() == type);
    }

    /**
     * PFE: the student asks their academic supervisor for the authorization to defend (the internship is approved).
     * The supervisor is notified; asking again reminds them.
     */
    public Internship requestAuthorization(Internship internship) {
        if (!internship.getNature().isRequiresDefense()) {
            throw new BusinessRuleException("internship.noDefense", "This kind of internship has no defense.");
        }
        if (internship.getStatus() != InternshipStatus.APPROVED || internship.getAcademicSupervisorId() == null) {
            throw new BusinessRuleException("internship.transition",
                    "The authorization is asked once the internship is approved.");
        }
        internship.setAuthorizationRequestedAt(Instant.now());
        events.publishEvent(new InternshipAuthorizationRequested(internship.getEstablishmentId(), internship.getId(),
                internship.getAcademicSupervisorId()));
        return internship;
    }

    /**
     * Demande de soutenance, once the academic supervisor authorized it: needs a report and a defense session whose
     * request period is open.
     */
    public Internship requestDefense(Internship internship, UUID defenseSessionId) {
        if (!internship.getNature().isRequiresDefense()) {
            throw new BusinessRuleException("internship.noDefense", "This kind of internship has no defense.");
        }
        if (internship.getStatus() != InternshipStatus.AUTHORIZED_BY_SUPERVISOR) {
            throw new BusinessRuleException("internship.transition",
                    "Your academic supervisor must authorize you before you request a defense.");
        }
        DefenseSession session = sessions.findById(defenseSessionId)
                .orElseThrow(() -> new NotFoundException("DefenseSession", defenseSessionId));
        LocalDate today = LocalDate.now();
        boolean open = (session.getRequestsOpenFrom() == null || !today.isBefore(session.getRequestsOpenFrom()))
                && (session.getRequestsOpenTo() == null || !today.isAfter(session.getRequestsOpenTo()));
        if (!open) {
            throw new BusinessRuleException("internship.requestsClosed", "Defense requests are closed for this session.");
        }
        boolean hasReport = internship.getDocuments().stream()
                .anyMatch(d -> d.getDocumentType() == InternshipDocumentType.REPORT);
        if (internship.getNature().isRequiresReport() && !hasReport) {
            throw new BusinessRuleException("internship.reportMissing", "Upload your report before requesting a defense.");
        }
        move(internship, InternshipStatus.DEFENSE_REQUESTED, null);
        internship.setRequestedSession(session);
        internship.setDefenseRequestedAt(Instant.now());
        return internship;
    }

    /** The academic supervisor authorizes the PFE student to request a defense. */
    public Internship authorizeBySupervisor(Internship internship, UUID teacherId) {
        if (!teacherId.equals(internship.getAcademicSupervisorId())) {
            throw new NotFoundException("Internship", internship.getId());
        }
        move(internship, InternshipStatus.AUTHORIZED_BY_SUPERVISOR, null);
        return internship;
    }

    /** The internship office gives the final authorization to defend. */
    public Internship authorizeDefense(UUID id) {
        Internship internship = internship(id);
        move(internship, InternshipStatus.AUTHORIZED_TO_DEFEND, null);
        return internship;
    }

    /** Moves the internship to the next step, keeps the history and tells other modules. */
    /** A published defense grade was taken back: the internship is « defended » again. */
    void withdrawValidation(Internship internship) {
        internship.getStatusChanges().add(change(internship, internship.getStatus(), InternshipStatus.DEFENDED, null));
        internship.setStatus(InternshipStatus.DEFENDED);
    }

    void move(Internship internship, InternshipStatus to, String comment) {
        InternshipStatus from = internship.getStatus();
        if (!NEXT.get(from).contains(to)) {
            throw new BusinessRuleException("internship.transition",
                    "An internship cannot go from " + from + " to " + to + ".");
        }
        if (to == InternshipStatus.VALIDATED) {
            requireDocuments(internship);
        }
        internship.setStatus(to);
        internship.getStatusChanges().add(change(internship, from, to, comment));
        events.publishEvent(new InternshipStatusChanged(internship.getEstablishmentId(), internship.getId(),
                internship.getStudentId(), internship.getAcademicSupervisorId(), to.name(), comment));
    }

    private static InternshipStatusChange change(Internship internship, InternshipStatus from, InternshipStatus to,
            String comment) {
        InternshipStatusChange change = new InternshipStatusChange();
        change.setInternship(internship);
        change.setFromStatus(from);
        change.setToStatus(to);
        change.setComment(comment);
        return change;
    }
}
