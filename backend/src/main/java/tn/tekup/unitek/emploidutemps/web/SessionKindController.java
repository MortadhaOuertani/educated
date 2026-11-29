package tn.tekup.unitek.emploidutemps.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Sort;
import tn.tekup.unitek.shared.web.ListQuery;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.emploidutemps.domain.SessionKind;
import tn.tekup.unitek.emploidutemps.domain.SessionKindRepository;
import tn.tekup.unitek.shared.domain.SessionType;
import tn.tekup.unitek.shared.web.NotFoundException;

@Tag(name = "Session types", description = "Types de séance: name, colour and category")
@RestController
@RequestMapping("/api/emploidutemps/session-kinds")
class SessionKindController {

    record SessionKindDto(UUID id, Long recordNumber, String name, String color, SessionType category,
            boolean active) {
        static SessionKindDto from(SessionKind k) {
            return new SessionKindDto(k.getId(), k.getRecordNumber(), k.getName(), k.getColor(), k.getCategory(),
                    k.isActive());
        }
    }

    record SessionKindRequest(@NotBlank @Size(max = 80) String name,
            @NotNull @Pattern(regexp = "#[0-9a-fA-F]{6}") String color, @NotNull SessionType category) {
    }

    private final SessionKindRepository kinds;

    private static final ListQuery.Shape KINDS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "name", "name", "category", "category", "color", "color"),
            List.of("name"), Sort.by("name"));

    SessionKindController(SessionKindRepository kinds) {
        this.kinds = kinds;
    }

    @GetMapping
    @PreAuthorize("@perm.can('SessionKind', 'READ')")
    Object list(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(kinds, KINDS, SessionKindDto::from);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('SessionKind', 'CREATE')")
    @Transactional
    SessionKindDto create(@Valid @RequestBody SessionKindRequest r) {
        return SessionKindDto.from(kinds.save(apply(new SessionKind(), r)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("@perm.can('SessionKind', 'WRITE')")
    @Transactional
    SessionKindDto update(@PathVariable UUID id, @Valid @RequestBody SessionKindRequest r) {
        return SessionKindDto.from(apply(kinds.findById(id).orElseThrow(() -> new NotFoundException("SessionKind", id)), r));
    }

    private static SessionKind apply(SessionKind kind, SessionKindRequest r) {
        kind.setName(r.name().trim());
        kind.setColor(r.color().toLowerCase());
        kind.setCategory(r.category());
        return kind;
    }
}
