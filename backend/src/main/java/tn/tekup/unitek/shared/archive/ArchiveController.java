package tn.tekup.unitek.shared.archive;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Deleting (archiving) an object of the back office, with the role's DELETE right on its type. */
@Tag(name = "Archive", description = "Delete (archive) back-office objects")
@RestController
@RequestMapping("/api/archive")
class ArchiveController {

    private final ArchiveService archive;

    ArchiveController(ArchiveService archive) {
        this.archive = archive;
    }

    @DeleteMapping("/{type}/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@perm.can(#type, 'DELETE')")
    @Operation(summary = "Delete an object (it is archived: hidden from the lists, still readable where referenced)")
    void archive(@PathVariable String type, @PathVariable UUID id) {
        archive.archive(type, id);
    }
}
