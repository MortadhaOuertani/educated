package tn.tekup.unitek.assiduite.web;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.assiduite.service.AbsencePilotService;
import tn.tekup.unitek.assiduite.service.AbsencePilotService.Attention;
import tn.tekup.unitek.assiduite.service.AbsencePilotService.Pilot;
import tn.tekup.unitek.assiduite.service.AbsencePilotService.Rate;
import tn.tekup.unitek.assiduite.service.AttendanceService;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.parametrage.api.SchoolClassInfo;
import tn.tekup.unitek.pedagogie.api.TeachingAssignmentInfo;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;
import tn.tekup.unitek.shared.web.BusinessRuleException;

@Tag(name = "Attendance (assiduite)", description = "Calls, absences, justification requests and teacher hours")
@RestController
@RequestMapping("/api/assiduite")
class AbsencePilotController {

    /** Absences of a class or of a subject in a class; percent = absences out of the attendance lines. */
    record RateDto(UUID id, String label, String detail, int lines, int absences, int unjustified, int late,
            BigDecimal percent) {
    }

    record PilotDto(LocalDate from, LocalDate to, BigDecimal atRiskPercent, BigDecimal criticalPercent, int callsDue,
            int callsDone, RateDto overall, List<RateDto> byClass, List<RateDto> bySubject) {
    }

    record AttentionDto(int callsDue, int callsNotDone, BigDecimal absencePercent, BigDecimal atRiskPercent,
            long hoursToValidate, long justificationsWaiting) {
    }

    private static final int MAX_DAYS = 400;

    private final AbsencePilotService pilot;
    private final AttendanceService attendance;
    private final ParametrageDirectory parametrage;
    private final TeachingDirectory teaching;

    AbsencePilotController(AbsencePilotService pilot, AttendanceService attendance, ParametrageDirectory parametrage,
            TeachingDirectory teaching) {
        this.pilot = pilot;
        this.attendance = attendance;
        this.parametrage = parametrage;
        this.teaching = teaching;
    }

    @GetMapping("/absence-pilot")
    @PreAuthorize("@perm.can('AttendanceRecord', 'READ')")
    @Operation(summary = "Pilotage des absences: absence rates by class and by subject between two dates "
            + "(confirmed calls only), and how many calls were made")
    PilotDto absencePilot(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) UUID schoolClassId) {
        if (to.isBefore(from) || from.plusDays(MAX_DAYS).isBefore(to)) {
            throw new BusinessRuleException("absencePilot.period", "Choose a period of at most " + MAX_DAYS + " days.");
        }
        Pilot p = pilot.pilot(from, to, schoolClassId, LocalDateTime.now());
        var policy = attendance.policy();
        Map<UUID, String> classCodes = new HashMap<>();
        Map<UUID, TeachingAssignmentInfo> assignments = new HashMap<>();
        List<RateDto> byClass = p.byClass().stream()
                .map(r -> dto(r, classCode(r.key(), classCodes), null)).toList();
        List<RateDto> bySubject = p.bySubject().stream().map(r -> {
            TeachingAssignmentInfo a = assignments.computeIfAbsent(r.key(),
                    id -> teaching.findAssignment(id).orElse(null));
            return dto(r, a == null ? "Matière" : a.subjectName(),
                    a == null ? null : classCode(a.schoolClassId(), classCodes));
        }).toList();
        return new PilotDto(from, to, policy.getAtRiskPercent(), policy.getCriticalPercent(), p.callsDue(),
                p.callsDone(), dto(p.overall(), "Toutes les classes", null), byClass, bySubject);
    }

    @GetMapping("/attention")
    @PreAuthorize("@perm.can('AttendanceSheet', 'READ')")
    @Operation(summary = "Counts for the dashboard: calls of the last 7 days not made, absence rate, teacher hours "
            + "to validate, justifications waiting")
    AttentionDto attention() {
        Attention a = pilot.attention(LocalDateTime.now());
        return new AttentionDto(a.callsDue(), a.callsNotDone(), a.absencePercent(),
                attendance.policy().getAtRiskPercent(), a.hoursToValidate(), a.justificationsWaiting());
    }

    private String classCode(UUID id, Map<UUID, String> cache) {
        return cache.computeIfAbsent(id, k -> parametrage.findSchoolClass(k).map(SchoolClassInfo::code).orElse("—"));
    }

    private static RateDto dto(Rate r, String label, String detail) {
        return new RateDto(r.key(), label, detail, r.lines(), r.absences(), r.unjustified(), r.late(), r.percent());
    }
}
