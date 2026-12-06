package tn.tekup.unitek.scolarite.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.scolarite.domain.IdDocumentType;
import tn.tekup.unitek.scolarite.domain.MaritalStatus;
import tn.tekup.unitek.scolarite.domain.PreRegistrationRequest;
import tn.tekup.unitek.scolarite.domain.PreRegistrationRequestRepository;
import tn.tekup.unitek.scolarite.domain.PreRegistrationStatus;
import tn.tekup.unitek.scolarite.service.EnrollmentService;
import tn.tekup.unitek.scolarite.service.PreRegistrationService;
import tn.tekup.unitek.scolarite.service.PreRegistrationService.ApplicationData;
import tn.tekup.unitek.shared.domain.Gender;
import tn.tekup.unitek.shared.domain.PersonInfo;
import tn.tekup.unitek.shared.security.Permissions;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.ListQuery;
import tn.tekup.unitek.shared.web.NotFoundException;

/** Back office of the préinscriptions: list, edit, change status (one or many), validate the enrollment. */
@Tag(name = "Pre-registrations (scolarite)", description = "Candidates' requests, acceptance, refusal, enrollment validation")
@RestController
@RequestMapping("/api/scolarite")
class PreRegistrationController {

    private static final ListQuery.Shape REQUESTS = new ListQuery.Shape(
            Map.ofEntries(Map.entry("recordNumber", "recordNumber"), Map.entry("academicYearId", "academicYearId"),
                    Map.entry("status", "status"), Map.entry("studyLevelId", "studyLevelId"),
                    Map.entry("studyRhythm", "studyRhythm"), Map.entry("gender", "applicant.gender"),
                    Map.entry("governorate", "applicant.address.governorate"),
                    Map.entry("lastName", "applicant.lastName"), Map.entry("firstName", "applicant.firstName"),
                    Map.entry("email", "applicant.email"), Map.entry("createdAt", "createdAt"),
                    Map.entry("baccalaureateYear", "baccalaureateYear"),
                    Map.entry("baccalaureateSection", "baccalaureateSection"),
                    Map.entry("baccalaureateAverage", "baccalaureateAverage"),
                    Map.entry("nationality", "applicant.nationality"), Map.entry("birthDate", "applicant.birthDate"),
                    Map.entry("birthPlace", "applicant.birthPlace"),
                    Map.entry("lastStudyInstitution", "lastStudyInstitution"), Map.entry("programId", "programId")),
            List.of("applicant.lastName", "applicant.firstName", "applicant.email", "applicant.mobile",
                    "idDocumentNumber"),
            Sort.by(Sort.Direction.DESC, "createdAt"));

    private final PreRegistrationService service;
    private final EnrollmentService enrollments;
    private final PreRegistrationRequestRepository repository;
    private final Permissions perm;

    PreRegistrationController(PreRegistrationService service, EnrollmentService enrollments,
            PreRegistrationRequestRepository repository, Permissions perm) {
        this.perm = perm;
        this.service = service;
        this.enrollments = enrollments;
        this.repository = repository;
    }

    record PreRegistrationDto(UUID id, Long recordNumber, PreRegistrationStatus status, Instant createdAt,
            UUID academicYearId, UUID studyLevelId, String studyRhythm, String firstName, String lastName,
            Gender gender, LocalDate birthDate, String birthPlace, MaritalStatus maritalStatus, String nationality,
            String mobile, String email, IdDocumentType idDocumentType, String idDocumentNumber, String country,
            String governorate, String city, String addressLine, String baccalaureateCountry,
            Integer baccalaureateYear, String baccalaureateSection, BigDecimal baccalaureateAverage,
            String lastStudyCountry, String lastStudyInstitution, String lastStudyDiploma, String lastStudySpecialty,
            String lastStudyLevel, Integer lastStudyYear, String decisionNote, Instant reviewedAt, UUID studentId,
            UUID enrollmentId, UUID paymentModeId, int documents) {
        static PreRegistrationDto from(PreRegistrationRequest r) {
            PersonInfo p = r.getApplicant();
            var a = p.address();
            return new PreRegistrationDto(r.getId(), r.getRecordNumber(), r.getStatus(), r.getCreatedAt(),
                    r.getAcademicYearId(), r.getStudyLevelId(), r.getStudyRhythm(), p.firstName(), p.lastName(),
                    p.gender(), p.birthDate(), p.birthPlace(), r.getMaritalStatus(), p.nationality(), p.mobile(),
                    p.email(), r.getIdDocumentType(), r.getIdDocumentNumber(), a == null ? null : a.country(),
                    a == null ? null : a.governorate(), a == null ? null : a.city(), a == null ? null : a.line1(),
                    r.getBaccalaureateCountry(), r.getBaccalaureateYear(), r.getBaccalaureateSection(),
                    r.getBaccalaureateAverage(), r.getLastStudyCountry(), r.getLastStudyInstitution(),
                    r.getLastStudyDiploma(), r.getLastStudySpecialty(), r.getLastStudyLevel(), r.getLastStudyYear(),
                    r.getDecisionNote(), r.getReviewedAt(),
                    r.getConvertedTo() == null ? null : r.getConvertedTo().getId(), r.getEnrollmentId(),
                    r.getPaymentModeId(), r.getDocuments().size());
        }
    }

    /** The form's fields, as the public page sends them. */
    record ApplicationRequest(@Size(max = 255) String firstName, @Size(max = 255) String lastName, Gender gender,
            LocalDate birthDate, @Size(max = 255) String birthPlace, MaritalStatus maritalStatus,
            @Size(max = 255) String nationality, @Size(max = 30) String mobile, @Size(max = 255) String email,
            IdDocumentType idDocumentType, @Size(max = 50) String idDocumentNumber, @Size(max = 100) String country,
            @Size(max = 100) String governorate, @Size(max = 100) String city, @Size(max = 255) String addressLine,
            @Size(max = 100) String baccalaureateCountry, Integer baccalaureateYear,
            @Size(max = 100) String baccalaureateSection, @Size(max = 100) String lastStudyCountry,
            @Size(max = 255) String lastStudyInstitution, @Size(max = 255) String lastStudyDiploma,
            @Size(max = 255) String lastStudySpecialty, @Size(max = 100) String lastStudyLevel, Integer lastStudyYear,
            UUID studyLevelId, @Size(max = 20) String studyRhythm, boolean consent, String website) {
        ApplicationData data() {
            return new ApplicationData(firstName, lastName, gender, birthDate, birthPlace, maritalStatus,
                    nationality, mobile, email, idDocumentType, idDocumentNumber, country, governorate, city,
                    addressLine, baccalaureateCountry, baccalaureateYear, baccalaureateSection, lastStudyCountry,
                    lastStudyInstitution, lastStudyDiploma, lastStudySpecialty, lastStudyLevel, lastStudyYear,
                    studyLevelId, studyRhythm);
        }
    }

    record StatusRequest(@NotEmpty @Size(max = 500) List<UUID> ids, @NotNull PreRegistrationStatus status,
            @Size(max = 1000) String note, UUID studyLevelId, UUID paymentModeId) {
    }

    record Failure(UUID id, String code, String message) {
    }

    /** What a change on several rows did: the rows changed, and why the others were not. */
    record BatchResult(List<UUID> done, List<Failure> failed) {
    }

    record ValidateRequest(@NotNull UUID schoolClassId, LocalDate date) {
    }

    @GetMapping("/pre-registrations")
    @PreAuthorize("@perm.can('PreRegistrationRequest', 'READ')")
    @Transactional(readOnly = true)
    Object list(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(repository, REQUESTS, PreRegistrationDto::from);
    }

    /** How many requests of the year are in each status (the counters above the list). */
    @GetMapping("/pre-registrations/counts")
    @PreAuthorize("@perm.can('PreRegistrationRequest', 'READ')")
    @Transactional(readOnly = true)
    Map<PreRegistrationStatus, Long> counts(@RequestParam UUID academicYearId) {
        Map<PreRegistrationStatus, Long> counts = new java.util.EnumMap<>(PreRegistrationStatus.class);
        for (PreRegistrationStatus status : PreRegistrationStatus.values()) {
            counts.put(status, repository.count((root, q, cb) -> cb.and(
                    cb.equal(root.get("academicYearId"), academicYearId), cb.equal(root.get("status"), status))));
        }
        return counts;
    }

    @GetMapping("/pre-registrations/{id}")
    @PreAuthorize("@perm.can('PreRegistrationRequest', 'READ')")
    @Transactional(readOnly = true)
    PreRegistrationDto get(@PathVariable UUID id) {
        return PreRegistrationDto.from(service.get(id));
    }

    @PutMapping("/pre-registrations/{id}")
    @PreAuthorize("@perm.can('PreRegistrationRequest', 'WRITE')")
    @Transactional
    PreRegistrationDto update(@PathVariable UUID id, @Valid @RequestBody ApplicationRequest r) {
        return PreRegistrationDto.from(service.update(id, r.data()));
    }

    /** Changes the status of one or many requests; each row is its own transaction, so one refusal stops nothing. */
    @PostMapping("/pre-registrations/status")
    @PreAuthorize("@perm.can('PreRegistrationRequest', 'WRITE')")
    BatchResult changeStatus(@Valid @RequestBody StatusRequest r) {
        if (r.status() == PreRegistrationStatus.ACCEPTED
                && !perm.can("Student", "CREATE")) {
            throw new org.springframework.security.access.AccessDeniedException("Accepting creates students.");
        }
        List<UUID> done = new ArrayList<>();
        List<Failure> failed = new ArrayList<>();
        for (UUID id : new LinkedHashSet<>(r.ids())) {
            try {
                service.changeStatus(id, r.status(), r.note(), r.studyLevelId(), r.paymentModeId());
                done.add(id);
            } catch (BusinessRuleException e) {
                failed.add(new Failure(id, e.getCode(), e.getMessage()));
            } catch (NotFoundException e) {
                failed.add(new Failure(id, "notFound", e.getMessage()));
            } catch (org.springframework.dao.DataIntegrityViolationException e) {
                failed.add(new Failure(id, "duplicateOrInvalidReference", "Duplicate data."));
            }
        }
        return new BatchResult(done, failed);
    }

    /** Valide l'inscription d'un candidat accepté: sa classe; il devient inscrit. */
    @PostMapping("/enrollments/{enrollmentId}/validate")
    @PreAuthorize("@perm.can('Enrollment', 'WRITE')")
    @Transactional
    ScolariteDtos.EnrollmentDto validate(@PathVariable UUID enrollmentId, @Valid @RequestBody ValidateRequest r) {
        return ScolariteDtos.EnrollmentDto.from(enrollments.validate(enrollmentId, r.schoolClassId(), r.date()));
    }
}
