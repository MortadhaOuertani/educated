package tn.tekup.unitek.shared.archive;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Changing the state of a back-office object (active, published, closed...), with the role's WRITE right on its type. */
@Tag(name = "States", description = "Activate, deactivate, unpublish, close or reopen back-office objects")
@RestController
@RequestMapping("/api/states")
class StateController {

    record StateRequest(@NotBlank String action) {
    }

    private final StateService states;

    StateController(StateService states) {
        this.states = states;
    }

    @PutMapping("/{type}/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@perm.can(#type, 'WRITE')")
    @Operation(summary = "Run a state change: ACTIVATE, DEACTIVATE, UNPUBLISH, CLOSE, REOPEN...")
    void apply(@PathVariable String type, @PathVariable UUID id, @Valid @RequestBody StateRequest request) {
        states.apply(type, id, request.action());
    }
}
