package tn.tekup.unitek.scolarite.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import tn.tekup.unitek.scolarite.domain.EnrollmentRepository;
import tn.tekup.unitek.scolarite.domain.PreRegistrationDocument;
import tn.tekup.unitek.scolarite.domain.PreRegistrationRequest;
import tn.tekup.unitek.scolarite.domain.PreRegistrationRequestRepository;
import tn.tekup.unitek.scolarite.domain.PreRegistrationStatus;
import tn.tekup.unitek.shared.domain.PersonType;
import tn.tekup.unitek.shared.files.FileStorage;
import tn.tekup.unitek.shared.files.StoredFile;
import tn.tekup.unitek.shared.security.CurrentUser;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/**
 * The pieces of an accepted candidate's file (CIN, bac transcript, photo...): the student adds them from the student
 * portal after the acceptance (not in the public form); the staff sees them on the pre-registration.
 */
@Tag(name = "Admission documents", description = "Pieces of the file an accepted candidate adds after acceptance")
@RestController
@RequestMapping("/api")
class AdmissionDocumentsController {

    /** What the student may send; « Autre » covers the rest. */
    static final List<String> LABELS = List.of("Carte d'identité ou passeport", "Relevé de notes du bac",
            "Attestation de réussite au bac", "Photo d'identité", "Relevés de notes universitaires",
            "Diplôme universitaire", "Autre");
    private static final long MAX_BYTES = 5L * 1024 * 1024;
    private static final Set<String> TYPES = FileStorage.PROOF_TYPES;
    private static final int MAX_DOCUMENTS = 20;

    private final PreRegistrationRequestRepository requests;
    private final EnrollmentRepository enrollments;
    private final FileStorage files;
    private final CurrentUserProvider currentUser;

    AdmissionDocumentsController(PreRegistrationRequestRepository requests, EnrollmentRepository enrollments,
            FileStorage files, CurrentUserProvider currentUser) {
        this.requests = requests;
        this.enrollments = enrollments;
        this.files = files;
        this.currentUser = currentUser;
    }

    record DocumentDto(UUID id, String label, String fileName, Long sizeBytes, Instant uploadedAt) {
    }

    /** The student's admission: where it stands, and the pieces already sent. */
    record AdmissionDto(Long fileNumber, PreRegistrationStatus status, String enrollmentStatus, boolean canUpload,
            List<String> labels, List<DocumentDto> documents) {
    }

    record LinkDto(String url) {
    }

    @GetMapping("/student/admission")
    @Transactional(readOnly = true)
    AdmissionDto mine() {
        return requests.findFirstByConvertedTo_IdOrderByCreatedAtDesc(studentId())
                .map(this::admission)
                .orElse(new AdmissionDto(null, null, null, false, LABELS, List.of()));
    }

    @PostMapping(value = "/student/admission/documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    AdmissionDto add(@RequestParam String label, @RequestParam MultipartFile file) {
        PreRegistrationRequest request = myRequest();
        if (!LABELS.contains(label)) {
            throw new BusinessRuleException("admission.label", "Choose the kind of document.");
        }
        if (request.getDocuments().size() >= MAX_DOCUMENTS) {
            throw new BusinessRuleException("admission.tooMany", "At most " + MAX_DOCUMENTS + " documents.");
        }
        PreRegistrationDocument document = new PreRegistrationDocument();
        document.setLabel(label);
        document.setFileId(files.store(file, MAX_BYTES, TYPES));
        document.setRequest(request);
        request.getDocuments().add(document);
        requests.flush();
        return admission(request);
    }

    @DeleteMapping("/student/admission/documents/{documentId}")
    @Transactional
    AdmissionDto remove(@PathVariable UUID documentId) {
        PreRegistrationRequest request = myRequest();
        if (!request.getDocuments().removeIf(d -> d.getId().equals(documentId))) {
            throw new NotFoundException("PreRegistrationDocument", documentId);
        }
        return admission(request);
    }

    /** The staff's view of a request's pieces. */
    @GetMapping("/scolarite/pre-registrations/{id}/documents")
    @PreAuthorize("@perm.can('PreRegistrationRequest', 'READ')")
    @Transactional(readOnly = true)
    List<DocumentDto> documentsOf(@PathVariable UUID id) {
        return requests.findById(id).orElseThrow(() -> new NotFoundException("PreRegistrationRequest", id))
                .getDocuments().stream().map(this::dto).toList();
    }

    @GetMapping("/scolarite/pre-registrations/{id}/documents/{documentId}/link")
    @PreAuthorize("@perm.can('PreRegistrationRequest', 'READ')")
    @Transactional(readOnly = true)
    LinkDto link(@PathVariable UUID id, @PathVariable UUID documentId) {
        PreRegistrationDocument document = requests.findById(id)
                .orElseThrow(() -> new NotFoundException("PreRegistrationRequest", id)).getDocuments().stream()
                .filter(d -> d.getId().equals(documentId)).findFirst()
                .orElseThrow(() -> new NotFoundException("PreRegistrationDocument", documentId));
        return new LinkDto(files.downloadUrl(document.getFileId(), Duration.ofMinutes(10)));
    }

    private PreRegistrationRequest myRequest() {
        PreRegistrationRequest request = requests.findFirstByConvertedTo_IdOrderByCreatedAtDesc(studentId())
                .orElseThrow(() -> new BusinessRuleException("admission.none", "No admission file for this account."));
        return request;
    }

    private AdmissionDto admission(PreRegistrationRequest r) {
        String enrollmentStatus = r.getEnrollmentId() == null ? null
                : enrollments.findById(r.getEnrollmentId()).map(e -> e.getStatus().name()).orElse(null);
        return new AdmissionDto(r.getRecordNumber(), r.getStatus(), enrollmentStatus, true, LABELS,
                r.getDocuments().stream().map(this::dto).toList());
    }

    private DocumentDto dto(PreRegistrationDocument d) {
        StoredFile file = files.get(d.getFileId());
        return new DocumentDto(d.getId(), d.getLabel(), file == null ? null : file.getOriginalName(),
                file == null ? null : file.getSizeBytes(), d.getCreatedAt());
    }

    private UUID studentId() {
        CurrentUser user = currentUser.require();
        if (!user.is(PersonType.STUDENT)) {
            throw new AccessDeniedException("Only students can use the student portal.");
        }
        return user.personId();
    }
}
