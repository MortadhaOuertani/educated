package tn.tekup.unitek.administration.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.administration.service.StudentAccess;
import tn.tekup.unitek.administration.service.StudentAccess.AccessInfo;
import tn.tekup.unitek.administration.service.StudentAccess.AccessResult;
import tn.tekup.unitek.administration.service.StudentAccess.SendResult;

/** Blocks or unblocks students' access to the platform, or emails their sign-in details (Étudiants screen). */
@Tag(name = "Student access", description = "Block or unblock students' sign-in, with a reason")
@RestController
@RequestMapping("/api/administration/student-access")
class StudentAccessController {

    private final StudentAccess access;

    StudentAccessController(StudentAccess access) {
        this.access = access;
    }

    record BlockRequest(@NotEmpty @Size(max = 2000) List<UUID> studentIds, @Size(max = 500) String reason) {
    }

    @GetMapping
    @PreAuthorize("@perm.can('Student', 'READ')")
    List<AccessInfo> list() {
        return access.studentAccess();
    }

    @PostMapping("/block")
    @PreAuthorize("@perm.can('Student', 'WRITE')")
    AccessResult block(@Valid @RequestBody BlockRequest r) {
        return access.block(r.studentIds(), r.reason());
    }

    @PostMapping("/unblock")
    @PreAuthorize("@perm.can('Student', 'WRITE')")
    AccessResult unblock(@Valid @RequestBody BlockRequest r) {
        return access.unblock(r.studentIds());
    }

    record SendRequest(@NotEmpty @Size(max = 500) List<UUID> studentIds) {
    }

    /** Emails each student a new temporary password, to be replaced at the next sign-in. */
    @PostMapping("/send")
    @PreAuthorize("@perm.can('Student', 'WRITE')")
    SendResult send(@Valid @RequestBody SendRequest r) {
        return access.sendAccess(r.studentIds());
    }
}
