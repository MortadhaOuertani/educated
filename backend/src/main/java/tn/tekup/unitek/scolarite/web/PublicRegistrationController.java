package tn.tekup.unitek.scolarite.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import tn.tekup.unitek.parametrage.api.AcademicYearInfo;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.scolarite.service.PreRegistrationService;
import tn.tekup.unitek.scolarite.web.PreRegistrationController.ApplicationRequest;
import tn.tekup.unitek.shared.UnitekProperties;
import tn.tekup.unitek.shared.security.EstablishmentDirectory;
import tn.tekup.unitek.shared.tenant.TenantContext;

/**
 * The public pre-registration page (no sign-in): what the form offers, and sending it. Without a code in the path,
 * the default establishment (TEK-UP). Sending is limited per address to slow down robots.
 */
@Tag(name = "Public pre-registration", description = "Candidates apply without an account")
@RestController
@RequestMapping("/api/public/registration")
class PublicRegistrationController {

    private final PreRegistrationService service;
    private final ParametrageDirectory parametrage;
    private final EstablishmentDirectory establishments;
    private final String defaultCode;
    private final int submitsPerHour;
    // shortcut: in-memory, per backend instance; move to Redis if several instances run behind a load balancer.
    private final Map<String, Deque<Instant>> submits = new ConcurrentHashMap<>();

    PublicRegistrationController(PreRegistrationService service, ParametrageDirectory parametrage,
            EstablishmentDirectory establishments, UnitekProperties properties,
            @Value("${unitek.registration.submits-per-hour:10}") int submitsPerHour) {
        this.submitsPerHour = submitsPerHour;
        this.service = service;
        this.parametrage = parametrage;
        this.establishments = establishments;
        this.defaultCode = properties.bootstrap() == null ? "TEKUP" : properties.bootstrap().establishmentCode();
    }

    record LevelOption(UUID id, String name, String rhythm) {
    }

    record FormDto(String establishmentName, String academicYear, boolean open, List<LevelOption> levels) {
    }

    record Submitted(Long fileNumber) {
    }

    @GetMapping({"/form", "/{code}/form"})
    FormDto form(@PathVariable(required = false) String code) {
        UUID establishment = establishment(code);
        return TenantContext.callAs(establishment, () -> {
            AcademicYearInfo year = parametrage.currentAcademicYear().orElse(null);
            List<LevelOption> levels = parametrage.activeStudyLevels().stream()
                    .map(l -> new LevelOption(l.id(), l.name(), l.rhythm())).toList();
            return new FormDto(establishments.nameOf(establishment).orElse(""), year == null ? null : year.code(),
                    year != null && !levels.isEmpty(), levels);
        });
    }

    @PostMapping({"", "/{code}"})
    @ResponseStatus(HttpStatus.CREATED)
    Submitted submit(@PathVariable(required = false) String code, @Valid @RequestBody ApplicationRequest r,
            HttpServletRequest http) {
        UUID establishment = establishment(code);
        throttle(http.getRemoteAddr());
        if (r.website() != null && !r.website().isBlank()) {
            // Honeypot: only robots fill the hidden field; they get a believable answer and nothing is stored.
            return new Submitted(null);
        }
        return TenantContext.callAs(establishment,
                () -> new Submitted(service.submit(r.data(), r.consent()).getRecordNumber()));
    }

    private UUID establishment(String code) {
        return establishments.idOfCode(code == null || code.isBlank() ? defaultCode : code)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown establishment"));
    }

    private void throttle(String address) {
        Instant now = Instant.now();
        Deque<Instant> times = submits.computeIfAbsent(address == null ? "?" : address, a -> new ArrayDeque<>());
        synchronized (times) {
            while (!times.isEmpty() && times.peekFirst().isBefore(now.minus(Duration.ofHours(1)))) {
                times.pollFirst();
            }
            if (times.size() >= submitsPerHour) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                        "Too many requests from this address, try again later.");
            }
            times.addLast(now);
        }
        if (submits.size() > 50_000) {
            submits.clear(); // bounded memory under a flood of addresses
        }
    }
}
