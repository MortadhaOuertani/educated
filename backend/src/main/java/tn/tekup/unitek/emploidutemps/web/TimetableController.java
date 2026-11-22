package tn.tekup.unitek.emploidutemps.web;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.emploidutemps.domain.SessionOccurrence;
import tn.tekup.unitek.emploidutemps.domain.TimeSlotTemplate;
import tn.tekup.unitek.emploidutemps.domain.TimeSlotType;
import tn.tekup.unitek.emploidutemps.domain.WeekPattern;
import tn.tekup.unitek.emploidutemps.service.TimetableService;
import tn.tekup.unitek.emploidutemps.service.TimetableService.SlotData;
import tn.tekup.unitek.emploidutemps.service.TimetableService.TimeSlotData;
import tn.tekup.unitek.emploidutemps.web.SessionViews.SessionDto;
import tn.tekup.unitek.emploidutemps.web.SessionViews.SlotDto;
import tn.tekup.unitek.emploidutemps.web.SessionViews.TimetableDto;

/** Back-office screens of the Emplois du temps module. */
@Tag(name = "Timetables (emploidutemps)", description = "Weekly timetables, slots, sessions and cancellations")
@RestController
@RequestMapping("/api/emploidutemps")
class TimetableController {

    @Schema(description = "A standard time slot (séance type) that timetables are built from.")
    record TimeSlotDto(
            UUID id,
            @Schema(description = "Short code shown in timetables", example = "S1") String code,
            @Schema(type = "string", format = "time", example = "08:45") LocalTime startTime,
            @Schema(type = "string", format = "time", example = "10:15") LocalTime endTime,
            @Schema(description = "DAY = cours du jour, EVENING = cours du soir (cours du jour aménagé)")
            TimeSlotType type,
            @Schema(description = "Position in the list (1 = first)", example = "1") Integer orderIndex) {
        static TimeSlotDto from(TimeSlotTemplate t) {
            return new TimeSlotDto(t.getId(), t.getCode(), t.getStartTime(), t.getEndTime(), t.getSlotType(),
                    t.getOrderIndex());
        }
    }

    @Schema(description = "A time slot to create or change.")
    record TimeSlotRequest(
            @Schema(description = "Short code, unique in the establishment", example = "S1")
            @NotBlank @Size(max = 20) String code,
            @Schema(type = "string", format = "time", example = "08:45") @NotNull LocalTime startTime,
            @Schema(type = "string", format = "time", example = "10:15") @NotNull LocalTime endTime,
            @Schema(description = "DAY = cours du jour, EVENING = cours du soir (cours du jour aménagé)",
                    example = "DAY") @NotNull TimeSlotType type,
            @Schema(description = "Position in the list. Leave empty to put a new slot last (or keep the current "
                    + "position on update).", example = "1") @Positive Integer orderIndex) {
        TimeSlotData data() {
            return new TimeSlotData(code, startTime, endTime, type, orderIndex);
        }
    }

    record NewTimetableRequest(@NotNull UUID schoolClassId, @NotNull UUID academicPeriodId, String name) {
    }

    record SlotRequest(@NotNull UUID teachingAssignmentId, UUID roomId, @NotNull DayOfWeek dayOfWeek,
            LocalTime startTime, LocalTime endTime, WeekPattern weekPattern, String timeSlotCode) {
    }

    /** Weeks to fill with the timetable: week numbers of the semester, or a part (P1 / P2). Empty = whole semester. */
    record PublishRequest(String part, List<Integer> weeks) {
    }

    record CancelRequest(String reason) {
    }

    private final TimetableService timetables;
    private final SessionViews views;

    TimetableController(TimetableService timetables, SessionViews views) {
        this.timetables = timetables;
        this.views = views;
    }

    @GetMapping("/time-slots")
    @PreAuthorize("@perm.can('TimeSlotTemplate', 'READ')")
    @Operation(summary = "List the time slots (programme des séances)",
            description = "Standard slots of the establishment, in display order. By default: day slots S1-S4 "
                    + "(08:45-10:15, 10:30-12:00, 12:45-14:15, 14:30-16:00) and evening slots S5-S6 "
                    + "(18:00-19:30, 19:45-21:15).")
    List<TimeSlotDto> timeSlots() {
        return timetables.timeSlots().stream().map(TimeSlotDto::from).toList();
    }

    @PostMapping("/time-slots")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('TimeSlotTemplate', 'CREATE')")
    @Transactional
    @Operation(summary = "Create a time slot")
    @ApiResponse(responseCode = "201", description = "Slot created")
    @ApiResponse(responseCode = "400", description = "Missing or invalid field", content = @Content)
    @ApiResponse(responseCode = "422", description = "The slot ends before it starts, or the code already exists",
            content = @Content)
    TimeSlotDto createTimeSlot(@Valid @RequestBody TimeSlotRequest r) {
        return TimeSlotDto.from(timetables.createTimeSlot(r.data()));
    }

    @PutMapping("/time-slots/{id}")
    @PreAuthorize("@perm.can('TimeSlotTemplate', 'WRITE')")
    @Transactional
    @Operation(summary = "Change a time slot",
            description = "Changes the code, times, type or position. Sessions already placed on this slot in a "
                    + "timetable keep their own times.")
    @ApiResponse(responseCode = "200", description = "Slot changed")
    @ApiResponse(responseCode = "404", description = "No slot with this id", content = @Content)
    @ApiResponse(responseCode = "422", description = "The slot ends before it starts, or the code already exists",
            content = @Content)
    TimeSlotDto updateTimeSlot(@PathVariable UUID id, @Valid @RequestBody TimeSlotRequest r) {
        return TimeSlotDto.from(timetables.updateTimeSlot(id, r.data()));
    }

    @DeleteMapping("/time-slots/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@perm.can('TimeSlotTemplate', 'DELETE')")
    @Operation(summary = "Delete a time slot", description = "Refused while a timetable still uses the slot.")
    @ApiResponse(responseCode = "204", description = "Slot deleted")
    @ApiResponse(responseCode = "404", description = "No slot with this id", content = @Content)
    @ApiResponse(responseCode = "422", description = "A timetable still uses this slot", content = @Content)
    void deleteTimeSlot(@PathVariable UUID id) {
        timetables.deleteTimeSlot(id);
    }

    @GetMapping("/timetables")
    @PreAuthorize("@perm.can('Timetable', 'READ')")
    @Transactional(readOnly = true)
    List<TimetableDto> timetables(@RequestParam UUID schoolClassId) {
        return timetables.timetablesOfClass(schoolClassId).stream().map(views::timetable).toList();
    }

    @GetMapping("/timetables/{id}")
    @PreAuthorize("@perm.can('Timetable', 'READ')")
    @Transactional(readOnly = true)
    TimetableDto timetable(@PathVariable UUID id) {
        return views.timetable(timetables.timetable(id));
    }

    @PostMapping("/timetables")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Timetable', 'CREATE')")
    @Transactional
    TimetableDto create(@Valid @RequestBody NewTimetableRequest r) {
        return views.timetable(timetables.create(r.schoolClassId(), r.academicPeriodId(), r.name()));
    }

    @PostMapping("/timetables/{id}/slots")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Timetable', 'WRITE')")
    @Transactional
    SlotDto addSlot(@PathVariable UUID id, @Valid @RequestBody SlotRequest r) {
        return views.slot(timetables.addSlot(id, new SlotData(r.teachingAssignmentId(), r.roomId(), r.dayOfWeek(),
                r.startTime(), r.endTime(), r.weekPattern(), r.timeSlotCode())));
    }

    @DeleteMapping("/timetables/{id}/slots/{slotId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@perm.can('Timetable', 'WRITE')")
    void removeSlot(@PathVariable UUID id, @PathVariable UUID slotId) {
        timetables.removeSlot(id, slotId);
    }

    @PostMapping("/timetables/{id}/publish")
    @PreAuthorize("@perm.can('Timetable', 'WRITE')")
    @Transactional
    TimetableDto publish(@PathVariable UUID id, @RequestBody(required = false) PublishRequest r) {
        return views.timetable(r == null ? timetables.publish(id, null, null)
                : timetables.publish(id, r.part(), r.weeks()));
    }

    /** Programme des séances of a class or a teacher between two dates. */
    @GetMapping("/sessions")
    @PreAuthorize("@perm.can('SessionOccurrence', 'READ')")
    @Transactional(readOnly = true)
    List<SessionDto> sessions(@RequestParam(required = false) UUID schoolClassId,
            @RequestParam(required = false) UUID teacherId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        List<SessionOccurrence> found = schoolClassId != null ? timetables.sessionsOfClass(schoolClassId, from, to)
                : teacherId != null ? timetables.sessionsOfTeacher(teacherId, from, to) : List.of();
        return views.sessions(found);
    }

    @PostMapping("/sessions/{id}/cancel")
    @PreAuthorize("@perm.can('SessionOccurrence', 'WRITE')")
    @Transactional
    SessionDto cancel(@PathVariable UUID id, @RequestBody CancelRequest r) {
        return views.sessions(List.of(timetables.cancelSession(id, r.reason()))).getFirst();
    }
}
