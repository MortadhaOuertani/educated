package tn.tekup.unitek.scolarite.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import tn.tekup.unitek.scolarite.domain.DocumentRequestRepository;
import tn.tekup.unitek.scolarite.domain.DocumentLanguage;
import tn.tekup.unitek.scolarite.domain.DocumentTypeRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import tn.tekup.unitek.shared.web.ListQuery;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.scolarite.domain.DocumentRequestStatus;
import tn.tekup.unitek.scolarite.service.DocumentRequestService;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.DocumentRequestDto;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.DocumentTypeDto;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.StatusChangeRequest;
import tn.tekup.unitek.shared.web.PageResponse;

/** Staff side of "Demandes de documents". */
@Tag(name = "Student records - Document requests", description = "Document types and processing of document requests")
@RestController
@RequestMapping("/api/scolarite")
class DocumentRequestController {

    private final DocumentRequestService documentRequests;

    private final DocumentRequestRepository requestRepository;

    private static final ListQuery.Shape REQUESTS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "status", "status", "documentTypeId", "documentType.id",
                    "studentId", "student.id", "matricule", "student.matricule",
                    "studentName", "student.person.lastName", "requestedAt", "createdAt"),
            List.of("student.matricule", "student.person.lastName", "student.person.firstName", "reason"),
            Sort.by(Sort.Direction.DESC, "createdAt"));

    private final DocumentTypeRepository typeRepository;

    DocumentRequestController(DocumentRequestService documentRequests, DocumentRequestRepository requestRepository,
            DocumentTypeRepository typeRepository) {
        this.typeRepository = typeRepository;
        this.requestRepository = requestRepository;
        this.documentRequests = documentRequests;
    }

    record DocumentTypeRequest(@NotBlank @Size(max = 50) String code, @NotBlank String label,
            @NotNull DocumentLanguage language, Boolean active) {
    }

    private static final ListQuery.Shape TYPES = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "code", "code", "label", "label.fr", "language", "language",
                    "active", "active"),
            List.of("code", "label.fr"), Sort.by("code", "language"));

    /**
     * The document catalogue; every signed-in user may read it (students need it to make a request). Only the
     * documents switched on, unless {@code active} is asked.
     */
    @GetMapping("/document-types")
    @Transactional(readOnly = true)
    Object documentTypes(@RequestParam Map<String, String> params) {
        ListQuery query = params.containsKey("active") ? ListQuery.of(params) : ListQuery.of(params).with("active", "true");
        return query.answer(typeRepository, TYPES, DocumentTypeDto::from);
    }

    @PostMapping("/document-types")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('DocumentType', 'CREATE')")
    @Transactional
    DocumentTypeDto createType(@Valid @RequestBody DocumentTypeRequest r) {
        return DocumentTypeDto.from(documentRequests.saveType(null, r.code(), r.label(), r.language(),
                r.active() == null || r.active()));
    }

    @PutMapping("/document-types/{id}")
    @PreAuthorize("@perm.can('DocumentType', 'WRITE')")
    @Transactional
    DocumentTypeDto updateType(@PathVariable UUID id, @Valid @RequestBody DocumentTypeRequest r) {
        return DocumentTypeDto.from(documentRequests.saveType(id, r.code(), r.label(), r.language(),
                r.active() == null || r.active()));
    }

    @GetMapping("/document-requests")
    @PreAuthorize("@perm.can('DocumentRequest', 'READ')")
    @Transactional(readOnly = true)
    Object list(@RequestParam Map<String, String> params) {
        return ListQuery.paged(params).answer(requestRepository, REQUESTS, DocumentRequestDto::from);
    }

    @PatchMapping("/document-requests/{id}/status")
    @PreAuthorize("@perm.can('DocumentRequest', 'WRITE')")
    @Transactional
    DocumentRequestDto changeStatus(@PathVariable UUID id, @Valid @RequestBody StatusChangeRequest r) {
        return DocumentRequestDto.from(documentRequests.changeStatus(id, r.status(), r.rejectionReason()));
    }
}
