package tn.tekup.unitek.scolarite.service;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.parametrage.api.AcademicYearInfo;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.parametrage.api.StudyLevelInfo;
import tn.tekup.unitek.scolarite.api.PreRegistrationDecided;
import tn.tekup.unitek.scolarite.api.PreRegistrationSubmitted;
import tn.tekup.unitek.scolarite.api.StudentAdmitted;
import tn.tekup.unitek.scolarite.api.StudentEnrolled;
import tn.tekup.unitek.scolarite.domain.Enrollment;
import tn.tekup.unitek.scolarite.domain.IdDocumentType;
import tn.tekup.unitek.scolarite.domain.MaritalStatus;
import tn.tekup.unitek.scolarite.domain.PreRegistrationRequest;
import tn.tekup.unitek.scolarite.domain.PreRegistrationRequestRepository;
import tn.tekup.unitek.scolarite.domain.PreRegistrationStatus;
import tn.tekup.unitek.scolarite.domain.Student;
import tn.tekup.unitek.scolarite.domain.StudentRepository;
import tn.tekup.unitek.shared.domain.Address;
import tn.tekup.unitek.shared.domain.Gender;
import tn.tekup.unitek.shared.domain.PersonInfo;
import tn.tekup.unitek.shared.domain.PersonType;
import tn.tekup.unitek.shared.events.AccountRequested;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.tenant.TenantContext;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/**
 * Préinscription: a candidate applies on the public page (SUBMITTED), the staff reviews it (UNDER_REVIEW), then
 * refuses it (REJECTED, with a reason) or accepts it (ACCEPTED): the candidate becomes a student with a pending
 * enrollment, a fee plan of the chosen payment mode and a sign-in account. Validating the enrollment (payment and
 * class) makes the request CONVERTED.
 */
@Service
@Transactional
public class PreRegistrationService {

    /** What the form asks (the public page and the staff's edit form send the same thing). */
    public record ApplicationData(String firstName, String lastName, Gender gender, LocalDate birthDate,
            String birthPlace, MaritalStatus maritalStatus, String nationality, String mobile, String email,
            IdDocumentType idDocumentType, String idDocumentNumber, String country, String governorate, String city,
            String addressLine, String baccalaureateCountry, Integer baccalaureateYear, String baccalaureateSection,
            String lastStudyCountry, String lastStudyInstitution, String lastStudyDiploma, String lastStudySpecialty,
            String lastStudyLevel, Integer lastStudyYear, UUID studyLevelId, String studyRhythm) {
    }

    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$");
    private static final Pattern PHONE = Pattern.compile("^\\+?[0-9 ]{8,20}$");
    private static final Set<String> RHYTHMS = Set.of("DAY", "EVENING");
    private static final String STUDENT_ROLE = "Étudiant";

    private final PreRegistrationRequestRepository requests;
    private final StudentRepository students;
    private final StudentService studentService;
    private final EnrollmentService enrollments;
    private final ParametrageDirectory parametrage;
    private final CurrentUserProvider currentUser;
    private final ApplicationEventPublisher events;

    public PreRegistrationService(PreRegistrationRequestRepository requests, StudentRepository students,
            StudentService studentService, EnrollmentService enrollments, ParametrageDirectory parametrage,
            CurrentUserProvider currentUser, ApplicationEventPublisher events) {
        this.requests = requests;
        this.students = students;
        this.studentService = studentService;
        this.enrollments = enrollments;
        this.parametrage = parametrage;
        this.currentUser = currentUser;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public PreRegistrationRequest get(UUID id) {
        return requests.findById(id).orElseThrow(() -> new NotFoundException("PreRegistrationRequest", id));
    }

    /** The public form: for the establishment's current academic year. */
    public PreRegistrationRequest submit(ApplicationData data, boolean consent) {
        if (!consent) {
            throw new BusinessRuleException("preRegistration.consent", "The rules must be read and accepted.");
        }
        AcademicYearInfo year = parametrage.currentAcademicYear().orElseThrow(() -> new BusinessRuleException(
                "preRegistration.closed", "Pre-registration is closed: there is no current academic year."));
        PreRegistrationRequest request = new PreRegistrationRequest();
        request.setAcademicYearId(year.id());
        apply(request, data);
        request.setConsentAt(Instant.now());
        request.setStatus(PreRegistrationStatus.SUBMITTED);
        request = requests.saveAndFlush(request);
        events.publishEvent(new PreRegistrationSubmitted(TenantContext.requireEstablishment(), request.getId(),
                request.getRecordNumber(), request.getApplicant().fullName().trim(), request.getApplicant().email()));
        return request;
    }

    /** The staff corrects a request; once accepted, the student's own record is what changes. */
    public PreRegistrationRequest update(UUID id, ApplicationData data) {
        PreRegistrationRequest request = get(id);
        if (request.getStatus() == PreRegistrationStatus.ACCEPTED
                || request.getStatus() == PreRegistrationStatus.CONVERTED) {
            throw new BusinessRuleException("preRegistration.decided",
                    "This request is accepted: change the student's record instead.");
        }
        apply(request, data);
        return request;
    }

    /**
     * Moves a request to another status. ACCEPTED needs the payment mode and admits the candidate; REJECTED needs the
     * reason, sent to the candidate. CONVERTED only comes from validating the enrollment.
     */
    public PreRegistrationRequest changeStatus(UUID id, PreRegistrationStatus target, String note,
            UUID paymentModeId) {
        PreRegistrationRequest request = get(id);
        PreRegistrationStatus from = request.getStatus();
        if (from == target) {
            return request;
        }
        boolean allowed = switch (target) {
            case SUBMITTED -> from == PreRegistrationStatus.UNDER_REVIEW;
            case UNDER_REVIEW -> from == PreRegistrationStatus.SUBMITTED || from == PreRegistrationStatus.REJECTED;
            case ACCEPTED, REJECTED -> from == PreRegistrationStatus.SUBMITTED
                    || from == PreRegistrationStatus.UNDER_REVIEW;
            case CONVERTED -> false;
        };
        if (!allowed) {
            throw new BusinessRuleException("preRegistration.transition",
                    "A request " + from + " cannot become " + target + ".");
        }
        String reason = note == null ? null : note.trim();
        if (target == PreRegistrationStatus.REJECTED && (reason == null || reason.isEmpty())) {
            throw new BusinessRuleException("preRegistration.reason", "Give the reason of the refusal.");
        }
        if (target == PreRegistrationStatus.ACCEPTED) {
            if (paymentModeId == null) {
                throw new BusinessRuleException("preRegistration.paymentMode", "Choose the payment mode.");
            }
            if (from == PreRegistrationStatus.REJECTED) {
                // Re-check: another live request of the same person may exist since the refusal.
                checkDuplicates(request);
            }
            admit(request, paymentModeId);
        }
        request.setStatus(target);
        if (target == PreRegistrationStatus.ACCEPTED || target == PreRegistrationStatus.REJECTED) {
            request.setDecisionNote(reason == null || reason.isEmpty() ? null : reason);
            request.setReviewedAt(Instant.now());
            request.setReviewedByUserId(currentUser.current().map(u -> u.userId()).orElse(null));
            events.publishEvent(new PreRegistrationDecided(TenantContext.requireEstablishment(), request.getId(),
                    request.getRecordNumber(), target.name(), request.getApplicant().fullName().trim(),
                    request.getApplicant().email(), request.getDecisionNote()));
        }
        return request;
    }

    /** The enrollment of an accepted candidate was validated: the request is done. */
    @EventListener
    void on(StudentEnrolled e) {
        requests.findByEnrollmentId(e.enrollmentId()).ifPresent(r -> r.setStatus(PreRegistrationStatus.CONVERTED));
    }

    private void admit(PreRegistrationRequest request, UUID paymentModeId) {
        PersonInfo applicant = request.getApplicant();
        if (applicant.nationalIdNumber() != null && students.existsByPerson_NationalIdNumber(applicant.nationalIdNumber())
                || applicant.passportNumber() != null && students.existsByPerson_PassportNumber(applicant.passportNumber())) {
            throw new BusinessRuleException("preRegistration.studentExists",
                    "A student with this identity document already exists.");
        }
        AcademicYearInfo year = parametrage.findAcademicYear(request.getAcademicYearId())
                .orElseThrow(() -> new NotFoundException("AcademicYear", request.getAcademicYearId()));
        LocalDate today = LocalDate.now();
        Student student = studentService.create(new StudentService.StudentData(applicant, nextMatricule(year),
                today, request.getBaccalaureateSection(), request.getBaccalaureateAverage(),
                request.getBaccalaureateYear(), request.getLastStudyInstitution()));
        student.setMaritalStatus(request.getMaritalStatus());
        Enrollment enrollment = enrollments.createPending(student, request.getAcademicYearId(),
                request.getStudyLevelId(), today);
        request.setConvertedTo(student);
        request.setEnrollmentId(enrollment.getId());
        request.setPaymentModeId(paymentModeId);
        UUID establishment = TenantContext.requireEstablishment();
        events.publishEvent(new StudentAdmitted(establishment, student.getId(), enrollment.getId(),
                request.getAcademicYearId(), request.getStudyLevelId(), paymentModeId));
        events.publishEvent(new AccountRequested(establishment, PersonType.STUDENT, student.getId(),
                student.getMatricule().toLowerCase(Locale.ROOT), applicant.email(), applicant.firstName(),
                applicant.lastName(), STUDENT_ROLE));
    }

    /** Matricule: the year the academic year starts, then a 5-digit number (202600001). */
    private String nextMatricule(AcademicYearInfo year) {
        students.lockMatriculeNumbering();
        String prefix = String.valueOf(year.startDate().getYear());
        String max = students.maxMatriculeStartingWith(prefix);
        long next = 1;
        if (max != null && max.length() > prefix.length()) {
            try {
                next = Long.parseLong(max.substring(prefix.length())) + 1;
            } catch (NumberFormatException ignored) {
                next = 1;
            }
        }
        String matricule;
        do {
            matricule = prefix + String.format("%05d", next++);
        } while (students.findByMatricule(matricule).isPresent());
        return matricule;
    }

    private void apply(PreRegistrationRequest request, ApplicationData d) {
        String firstName = required(d.firstName(), "firstName");
        String lastName = required(d.lastName(), "lastName");
        if (d.gender() == null) {
            invalid("gender");
        }
        if (d.birthDate() == null || d.birthDate().isAfter(LocalDate.now().minusYears(15))
                || d.birthDate().isBefore(LocalDate.now().minusYears(90))) {
            invalid("birthDate");
        }
        if (d.maritalStatus() == null) {
            invalid("maritalStatus");
        }
        String email = required(d.email(), "email").toLowerCase(Locale.ROOT);
        if (!EMAIL.matcher(email).matches() || email.length() > 255) {
            invalid("email");
        }
        String mobile = required(d.mobile(), "mobile");
        if (!PHONE.matcher(mobile).matches()) {
            invalid("mobile");
        }
        if (d.idDocumentType() == null) {
            invalid("idDocumentType");
        }
        String idNumber = required(d.idDocumentNumber(), "idDocumentNumber").replace(" ", "").toUpperCase(Locale.ROOT);
        if (d.idDocumentType() == IdDocumentType.CIN && !idNumber.matches("\\d{8}") || idNumber.length() > 50) {
            invalid("idDocumentNumber");
        }
        int thisYear = LocalDate.now().getYear();
        if (d.baccalaureateYear() == null || d.baccalaureateYear() < 1960 || d.baccalaureateYear() > thisYear) {
            invalid("baccalaureateYear");
        }
        if (d.lastStudyYear() != null && (d.lastStudyYear() < 1960 || d.lastStudyYear() > thisYear)) {
            invalid("lastStudyYear");
        }
        String rhythm = required(d.studyRhythm(), "studyRhythm");
        if (!RHYTHMS.contains(rhythm)) {
            invalid("studyRhythm");
        }
        StudyLevelInfo level = parametrage.findStudyLevel(d.studyLevelId())
                .orElseThrow(() -> new BusinessRuleException("preRegistration.level", "Choose a study level."));
        if (level.programId() == null) {
            throw new BusinessRuleException("preRegistration.level", "This study level has no program.");
        }

        PersonInfo old = request.getApplicant();
        boolean cin = d.idDocumentType() == IdDocumentType.CIN;
        request.setApplicant(new PersonInfo(firstName, lastName, old == null ? null : old.firstNameAr(),
                old == null ? null : old.lastNameAr(), d.gender(), d.birthDate(),
                required(d.birthPlace(), "birthPlace"), required(d.nationality(), "nationality"),
                cin ? idNumber : null, cin ? null : idNumber, email, old == null ? null : old.phone(), mobile,
                new Address(required(d.addressLine(), "addressLine"), null, required(d.city(), "city"), null,
                        required(d.governorate(), "governorate"), required(d.country(), "country")),
                old == null ? null : old.photoFileId()));
        request.setMaritalStatus(d.maritalStatus());
        request.setIdDocumentType(d.idDocumentType());
        request.setIdDocumentNumber(idNumber);
        request.setBaccalaureateCountry(required(d.baccalaureateCountry(), "baccalaureateCountry"));
        request.setBaccalaureateYear(d.baccalaureateYear());
        request.setBaccalaureateSection(required(d.baccalaureateSection(), "baccalaureateSection"));
        request.setLastStudyCountry(trim(d.lastStudyCountry()));
        request.setLastStudyInstitution(trim(d.lastStudyInstitution()));
        request.setLastStudyDiploma(trim(d.lastStudyDiploma()));
        request.setLastStudySpecialty(trim(d.lastStudySpecialty()));
        request.setLastStudyLevel(trim(d.lastStudyLevel()));
        request.setLastStudyYear(d.lastStudyYear());
        request.setStudyLevelId(level.id());
        request.setProgramId(level.programId());
        request.setStudyRhythm(rhythm);
        checkDuplicates(request);
    }

    private void checkDuplicates(PreRegistrationRequest request) {
        if (requests.emailTaken(request.getAcademicYearId(), request.getApplicant().email(), request.getId())) {
            throw new BusinessRuleException("preRegistration.duplicateEmail",
                    "A request with this email already exists for this academic year.");
        }
        if (requests.idDocumentTaken(request.getAcademicYearId(), request.getIdDocumentNumber(), request.getId())) {
            throw new BusinessRuleException("preRegistration.duplicateId",
                    "A request with this identity document already exists for this academic year.");
        }
    }

    private static String required(String value, String field) {
        String text = trim(value);
        if (text == null) {
            invalid(field);
        }
        if (text.length() > 255) {
            invalid(field);
        }
        return text;
    }

    private static String trim(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static void invalid(String field) {
        throw new BusinessRuleException("preRegistration.field." + field, "Missing or invalid field: " + field + ".");
    }
}
