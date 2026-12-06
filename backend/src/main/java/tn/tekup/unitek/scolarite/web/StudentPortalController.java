package tn.tekup.unitek.scolarite.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import tn.tekup.unitek.scolarite.service.DocumentRequestService;
import tn.tekup.unitek.scolarite.service.EnrollmentService;
import tn.tekup.unitek.scolarite.service.StudentService;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.DocumentRequestDto;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.StudentDto;
import tn.tekup.unitek.scolarite.web.ScolariteDtos.StudentProfileDto;
import tn.tekup.unitek.shared.domain.PersonInfo;
import tn.tekup.unitek.shared.domain.PersonType;
import tn.tekup.unitek.shared.files.FileStorage;
import tn.tekup.unitek.shared.security.CurrentUser;
import tn.tekup.unitek.shared.security.CurrentUserProvider;

/** Student portal: a student only ever sees and changes their own data here. */
@Tag(name = "Portal (student) - Profile & documents", description = "Student profile and document requests")
@RestController
@RequestMapping("/api/student")
class StudentPortalController {

    private final CurrentUserProvider currentUserProvider;
    private final StudentService students;
    private final EnrollmentService enrollments;
    private final DocumentRequestService documentRequests;
    private final FileStorage fileStorage;

    StudentPortalController(CurrentUserProvider currentUserProvider, StudentService students,
            EnrollmentService enrollments, DocumentRequestService documentRequests, FileStorage fileStorage) {
        this.currentUserProvider = currentUserProvider;
        this.students = students;
        this.enrollments = enrollments;
        this.documentRequests = documentRequests;
        this.fileStorage = fileStorage;
    }

    @GetMapping("/profile")
    StudentProfileDto profile() {
        UUID studentId = currentStudentId();
        return new StudentProfileDto(StudentDto.from(students.get(studentId)),
                enrollments.currentClassOf(studentId).orElse(null));
    }

    /** « Mon profil » : the student changes their own identity, contact and address details. */
    @PutMapping("/profile")
    @Transactional
    StudentProfileDto updateProfile(@org.springframework.web.bind.annotation.RequestBody PersonInfo details) {
        UUID studentId = currentStudentId();
        return new StudentProfileDto(StudentDto.from(students.updateOwnDetails(studentId, details)),
                enrollments.currentClassOf(studentId).orElse(null));
    }

    record PhotoDto(String url) {
    }

    /** The student's profile photo: a short-lived link, or null when there is none. */
    @GetMapping("/profile/photo")
    @Transactional(readOnly = true)
    PhotoDto photo() {
        UUID fileId = students.get(currentStudentId()).getPerson().photoFileId();
        return new PhotoDto(fileId == null ? null : fileStorage.imageUrl(fileId, PHOTO_LINK).orElse(null));
    }

    /** Sets the profile photo (JPG, PNG or WebP, 2 MB at most), shown in the student's space. */
    @PutMapping(value = "/profile/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    PhotoDto changePhoto(@RequestParam MultipartFile photo) {
        UUID fileId = fileStorage.store(photo, MAX_PHOTO_BYTES, FileStorage.IMAGE_TYPES);
        setPhoto(fileId);
        return new PhotoDto(fileStorage.imageUrl(fileId, PHOTO_LINK).orElse(null));
    }

    @DeleteMapping("/profile/photo")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void removePhoto() {
        setPhoto(null);
    }

    private void setPhoto(UUID fileId) {
        var student = students.get(currentStudentId());
        PersonInfo p = student.getPerson();
        student.setPerson(new PersonInfo(p.firstName(), p.lastName(), p.firstNameAr(), p.lastNameAr(), p.gender(),
                p.birthDate(), p.birthPlace(), p.nationality(), p.nationalIdNumber(), p.passportNumber(), p.email(),
                p.phone(), p.mobile(), p.address(), fileId));
    }

    private static final long MAX_PHOTO_BYTES = 2L * 1024 * 1024;
    private static final java.time.Duration PHOTO_LINK = java.time.Duration.ofHours(1);

    @GetMapping("/document-requests")
    @Transactional(readOnly = true)
    List<DocumentRequestDto> myDocumentRequests() {
        return documentRequests.requestsOf(currentStudentId()).stream().map(DocumentRequestDto::from).toList();
    }

    /** "Nouvelle demande": a document type, a reason and an optional proof (PDF/JPG/PNG, 5 MB). */
    @PostMapping(value = "/document-requests", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    DocumentRequestDto requestDocument(@RequestParam UUID documentTypeId,
            @RequestParam(required = false) String reason, @RequestParam(required = false) MultipartFile proof) {
        UUID studentId = currentStudentId();
        UUID proofFileId = proof == null || proof.isEmpty() ? null
                : fileStorage.store(proof, FileStorage.MAX_PROOF_BYTES, FileStorage.PROOF_TYPES);
        return DocumentRequestDto.from(documentRequests.create(studentId, documentTypeId, reason, proofFileId));
    }

    private UUID currentStudentId() {
        CurrentUser user = currentUserProvider.require();
        if (!user.is(PersonType.STUDENT)) {
            throw new AccessDeniedException("Only students can use the student portal.");
        }
        return user.personId();
    }
}
