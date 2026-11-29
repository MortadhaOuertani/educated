package tn.tekup.unitek.emploidutemps.web;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Sort;
import tn.tekup.unitek.shared.web.ListQuery;
import tn.tekup.unitek.emploidutemps.domain.CalendarClosureRepository;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.emploidutemps.domain.CalendarClosure;
import tn.tekup.unitek.emploidutemps.domain.ClosureType;
import tn.tekup.unitek.emploidutemps.domain.SessionOccurrence;
import tn.tekup.unitek.emploidutemps.service.CalendarService;
import tn.tekup.unitek.emploidutemps.service.HourVolumeService;
import tn.tekup.unitek.emploidutemps.service.HourVolumeService.Volume;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.parametrage.api.SchoolClassInfo;
import tn.tekup.unitek.pedagogie.api.TeachingAssignmentInfo;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;
import tn.tekup.unitek.emploidutemps.service.SlotControlService;
import tn.tekup.unitek.emploidutemps.service.SlotControlService.Conflict;
import tn.tekup.unitek.emploidutemps.web.SessionViews.SessionDto;
import tn.tekup.unitek.shared.web.BusinessRuleException;

@Tag(name = "Timetables (emploidutemps)", description = "Weekly timetables, slots, sessions and cancellations")
@RestController
@RequestMapping("/api/emploidutemps")
class CalendarController {

    record ClosureDto(UUID id, Long recordNumber, String label, ClosureType closureType, LocalDate startDate, LocalDate endDate) {
        static ClosureDto from(CalendarClosure c) {
            return new ClosureDto(c.getId(), c.getRecordNumber(), c.getLabel(), c.getClosureType(), c.getStartDate(), c.getEndDate());
        }
    }

    record ClosureRequest(@NotBlank @Size(max = 255) String label, @NotNull ClosureType closureType,
            @NotNull LocalDate startDate, @NotNull LocalDate endDate) {
    }

    /** Two sessions at the same time: what they share (ROOM, TEACHER, CLASS), its name, and the overlap. */
    record ConflictDto(String kind, UUID resourceId, String resourceLabel, LocalDate date, long overlapMinutes,
            SessionDto first, SessionDto second) {
    }

    record SlotControlDto(LocalDate from, LocalDate to, int scheduled, List<ConflictDto> conflicts,
            List<SessionDto> withoutTeacher, List<SessionDto> withoutRoom) {
    }

    /**
     * Volume horaire of a subject taught to a class: planned (assignment), scheduled (sessions not cancelled),
     * done (sessions already held), cancelled, and what remains to teach (planned - done, null without a plan).
     */
    record HourVolumeDto(UUID teachingAssignmentId, String subjectCode, String subjectName, String sessionType,
            UUID teacherId, String teacherName, UUID schoolClassId, String classCode, Integer plannedHours,
            BigDecimal scheduledHours, BigDecimal doneHours, BigDecimal cancelledHours, BigDecimal remainingHours,
            Integer donePercent) {
    }

    /** The longest period the control looks at in one call. */
    private static final int MAX_DAYS = 200;

    private final CalendarService calendar;
    private final SlotControlService slotControl;
    private final SessionViews views;
    private final HourVolumeService hourVolumes;
    private final TeachingDirectory teaching;
    private final ParametrageDirectory parametrage;

    private final CalendarClosureRepository closureRepository;

    private static final ListQuery.Shape CLOSURES = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "label", "label", "closureType", "closureType",
                    "startDate", "startDate", "endDate", "endDate"),
            List.of("label"), Sort.by("startDate"));

    CalendarController(CalendarService calendar, SlotControlService slotControl, SessionViews views,
            HourVolumeService hourVolumes, TeachingDirectory teaching, ParametrageDirectory parametrage,
            CalendarClosureRepository closureRepository) {
        this.closureRepository = closureRepository;
        this.hourVolumes = hourVolumes;
        this.teaching = teaching;
        this.parametrage = parametrage;
        this.calendar = calendar;
        this.slotControl = slotControl;
        this.views = views;
    }

    @GetMapping("/calendar-closures")
    @PreAuthorize("@perm.can('CalendarClosure', 'READ')")
    @Operation(summary = "List the university calendar's days without classes (public holidays, vacations)")
    Object closures(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).answer(closureRepository, CLOSURES, ClosureDto::from);
    }

    @PostMapping("/calendar-closures")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('CalendarClosure', 'CREATE')")
    @Operation(summary = "Add days without classes; timetables published afterwards create no session on them")
    ClosureDto createClosure(@Valid @RequestBody ClosureRequest r) {
        return ClosureDto.from(calendar.create(r.label(), r.closureType(), r.startDate(), r.endDate()));
    }

    @PutMapping("/calendar-closures/{id}")
    @PreAuthorize("@perm.can('CalendarClosure', 'WRITE')")
    @Transactional
    @Operation(summary = "Change days without classes; sessions already created stay as they are")
    ClosureDto updateClosure(@PathVariable UUID id, @Valid @RequestBody ClosureRequest r) {
        return ClosureDto.from(calendar.update(id, r.label(), r.closureType(), r.startDate(), r.endDate()));
    }

    @DeleteMapping("/calendar-closures/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@perm.can('CalendarClosure', 'DELETE')")
    @Operation(summary = "Remove days without classes from the calendar")
    void deleteClosure(@PathVariable UUID id) {
        calendar.delete(id);
    }

    @GetMapping("/slot-control")
    @PreAuthorize("@perm.can('SessionOccurrence', 'READ')")
    @Operation(summary = "Contrôle des créneaux: overlapping sessions (same room, teacher or class) and sessions "
            + "without a teacher or a room, between two dates")
    SlotControlDto slotControl(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        if (to.isBefore(from) || from.plusDays(MAX_DAYS).isBefore(to)) {
            throw new BusinessRuleException("slotControl.period", "Choose a period of at most " + MAX_DAYS + " days.");
        }
        SlotControlService.Report report = slotControl.check(from, to);
        // One lookup pass for every session of the report, then the DTOs by session id.
        List<SessionOccurrence> all = new ArrayList<>(report.withoutTeacher());
        all.addAll(report.withoutRoom());
        report.conflicts().forEach(c -> {
            all.add(c.first());
            all.add(c.second());
        });
        var dtos = views.sessions(all.stream().distinct().toList()).stream()
                .collect(java.util.stream.Collectors.toMap(SessionDto::id, d -> d));
        List<ConflictDto> conflicts = report.conflicts().stream().map(c -> conflict(c, dtos)).toList();
        return new SlotControlDto(from, to, report.scheduled(), conflicts,
                report.withoutTeacher().stream().map(s -> dtos.get(s.getId())).toList(),
                report.withoutRoom().stream().map(s -> dtos.get(s.getId())).toList());
    }

    @GetMapping("/hour-volumes")
    @PreAuthorize("@perm.can('TeachingAssignment', 'READ')")
    @Operation(summary = "Volume horaire: planned, scheduled, done and cancelled hours of each subject of a class "
            + "(schoolClassId) or of a teacher (teacherId)")
    List<HourVolumeDto> hourVolumes(@RequestParam(required = false) UUID schoolClassId,
            @RequestParam(required = false) UUID teacherId) {
        if ((schoolClassId == null) == (teacherId == null)) {
            throw new BusinessRuleException("hourVolume.scope", "Give either a class (schoolClassId) or a teacher (teacherId).");
        }
        List<TeachingAssignmentInfo> assignments = schoolClassId != null ? teaching.assignmentsOfClass(schoolClassId)
                : teaching.assignmentsOfTeacher(teacherId);
        Map<UUID, Volume> volumes = hourVolumes.volumes(assignments.stream().map(TeachingAssignmentInfo::id).toList(),
                LocalDateTime.now());
        Map<UUID, String> classCodes = new HashMap<>();
        return assignments.stream().map(a -> {
            Volume v = volumes.get(a.id());
            BigDecimal done = HourVolumeService.hours(v.doneMinutes());
            Integer planned = a.plannedHours();
            BigDecimal remaining = planned == null ? null : BigDecimal.valueOf(planned).subtract(done);
            Integer percent = planned == null || planned == 0 ? null
                    : done.multiply(BigDecimal.valueOf(100)).divide(BigDecimal.valueOf(planned), 0,
                            java.math.RoundingMode.HALF_UP).intValue();
            String classCode = classCodes.computeIfAbsent(a.schoolClassId(),
                    id -> parametrage.findSchoolClass(id).map(SchoolClassInfo::code).orElse(null));
            return new HourVolumeDto(a.id(), a.subjectCode(), a.subjectName(), a.sessionType().name(), a.teacherId(),
                    a.teacherName(), a.schoolClassId(), classCode, planned,
                    HourVolumeService.hours(v.scheduledMinutes()), done,
                    HourVolumeService.hours(v.cancelledMinutes()), remaining, percent);
        }).toList();
    }

    private static ConflictDto conflict(Conflict c, java.util.Map<UUID, SessionDto> dtos) {
        SessionDto first = dtos.get(c.first().getId());
        String label = switch (c.kind()) {
            case ROOM -> first.roomCode();
            case TEACHER -> first.teacherName();
            case CLASS -> first.classCode();
        };
        return new ConflictDto(c.kind().name(), c.resourceId(), label, c.first().getSessionDate(), c.overlapMinutes(),
                first, dtos.get(c.second().getId()));
    }
}
