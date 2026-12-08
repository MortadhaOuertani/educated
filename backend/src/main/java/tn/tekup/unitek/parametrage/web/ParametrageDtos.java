package tn.tekup.unitek.parametrage.web;

import jakarta.validation.constraints.Email;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import tn.tekup.unitek.parametrage.api.PeriodPart;
import tn.tekup.unitek.parametrage.domain.AcademicPeriod;
import tn.tekup.unitek.parametrage.domain.AcademicYear;
import tn.tekup.unitek.parametrage.domain.AcademicYearStatus;
import tn.tekup.unitek.parametrage.domain.Cycle;
import tn.tekup.unitek.parametrage.service.StructureService;
import tn.tekup.unitek.parametrage.domain.Diploma;
import tn.tekup.unitek.parametrage.domain.Specialization;
import tn.tekup.unitek.parametrage.domain.Establishment;
import tn.tekup.unitek.parametrage.domain.FeatureToggle;
import tn.tekup.unitek.parametrage.domain.Portal;
import tn.tekup.unitek.parametrage.domain.Program;
import tn.tekup.unitek.parametrage.domain.SchoolClass;
import tn.tekup.unitek.parametrage.domain.StudyLevel;
import tn.tekup.unitek.parametrage.domain.StudyRhythm;
import tn.tekup.unitek.shared.domain.LocalizedText;

/** Request and response bodies of the parametrage REST API. */
final class ParametrageDtos {

    private ParametrageDtos() {
    }

    record EstablishmentDto(UUID id, Long recordNumber, String code, LocalizedText name, String legalName,
            String email, String phone, String website, String logoUrl) {
        static EstablishmentDto from(Establishment e, String logoUrl) {
            return new EstablishmentDto(e.getId(), e.getRecordNumber(), e.getCode(), e.getName(), e.getLegalName(),
                    e.getEmail(), e.getPhone(), e.getWebsite(), logoUrl);
        }
    }

    record EstablishmentRequest(@NotBlank @Size(max = 255) String name, @Size(max = 255) String legalName,
            @Email @Size(max = 255) String email, @Size(max = 30) String phone, @Size(max = 255) String website) {
    }

    record PeriodDto(UUID id, Long recordNumber, String code, LocalizedText name, int orderIndex, LocalDate startDate, LocalDate endDate,
            List<PeriodPart> parts) {
        static PeriodDto from(AcademicPeriod p) {
            return new PeriodDto(p.getId(), p.getRecordNumber(), p.getCode(), p.getName(), p.getOrderIndex(), p.getStartDate(), p.getEndDate(),
                    PeriodPart.of(p.getStartDate(), p.getEndDate()));
        }
    }

    record AcademicYearDto(UUID id, Long recordNumber, String code, LocalDate startDate, LocalDate endDate, AcademicYearStatus status,
            boolean current, List<PeriodDto> periods) {
        static AcademicYearDto from(AcademicYear y) {
            return new AcademicYearDto(y.getId(), y.getRecordNumber(), y.getCode(), y.getStartDate(), y.getEndDate(), y.getStatus(),
                    y.isCurrent(), y.getPeriods().stream().map(PeriodDto::from).toList());
        }
    }

    record NewPeriodRequest(@NotBlank String code, @NotBlank String name, @NotNull LocalDate startDate,
            @NotNull LocalDate endDate) {
    }

    record NewAcademicYearRequest(@NotBlank @Size(max = 20) String code, @NotNull LocalDate startDate,
            @NotNull LocalDate endDate, @Valid List<NewPeriodRequest> periods) {
    }

    record CycleDto(UUID id, Long recordNumber, String code, LocalizedText name, Integer durationYears, boolean active) {
        static CycleDto from(Cycle c) {
            return new CycleDto(c.getId(), c.getRecordNumber(), c.getCode(), c.getName(), c.getDurationYears(), c.isActive());
        }
    }

    record RoomRequest(@NotBlank @Size(max = 20) String code, String name, Integer capacity,
            tn.tekup.unitek.parametrage.domain.RoomType roomType, Integer floor, String equipment, Boolean active) {
    }

    record RoomDto(UUID id, Long recordNumber, String code, String name, Integer capacity,
            tn.tekup.unitek.parametrage.domain.RoomType roomType, Integer floor, String equipment, boolean active) {
        static RoomDto from(tn.tekup.unitek.parametrage.domain.Room r) {
            return new RoomDto(r.getId(), r.getRecordNumber(), r.getCode(), r.getName(), r.getCapacity(), r.getRoomType(),
                    r.getFloor(), r.getEquipment(), r.isActive());
        }
    }

    record NewCycleRequest(@NotBlank @Size(max = 20) String code, @NotBlank String name, Integer durationYears) {
    }

    record ProgramDto(UUID id, Long recordNumber, String code, LocalizedText name, String diplomaTitle, UUID diplomaId, boolean active) {
        static ProgramDto from(Program p) {
            return new ProgramDto(p.getId(), p.getRecordNumber(), p.getCode(), p.getName(), p.getDiplomaTitle(),
                    p.getDiploma() == null ? null : p.getDiploma().getId(), p.isActive());
        }
    }

    record NewProgramRequest(@NotBlank @Size(max = 20) String code, @NotBlank String name, UUID diplomaId) {
    }

    record DiplomaDto(UUID id, Long recordNumber, String code, String name, boolean active) {
        static DiplomaDto from(Diploma d) {
            return new DiplomaDto(d.getId(), d.getRecordNumber(), d.getCode(), d.getName(), d.isActive());
        }
    }

    record DepartmentDto(UUID id, Long recordNumber, String code, String name) {
        static DepartmentDto from(tn.tekup.unitek.parametrage.domain.Department d) {
            return new DepartmentDto(d.getId(), d.getRecordNumber(), d.getCode(),
                    d.getName() == null ? d.getCode() : d.getName().fr());
        }
    }

    record DepartmentRequest(@NotBlank @Size(max = 20) String code, @NotBlank @Size(max = 255) String name) {
    }

    record DiplomaRequest(@NotBlank @Size(max = 20) String code, @NotBlank @Size(max = 255) String name) {
    }

    record SpecializationDto(UUID id, Long recordNumber, String code, LocalizedText name, UUID programId, boolean active) {
        static SpecializationDto from(Specialization s) {
            return new SpecializationDto(s.getId(), s.getRecordNumber(), s.getCode(), s.getName(), s.getProgram().getId(), s.isActive());
        }
    }

    record SpecializationRequest(@NotBlank @Size(max = 20) String code, @NotBlank String name,
            @NotNull UUID programId, Boolean active) {
    }

    record StudyLevelDto(UUID id, Long recordNumber, String code, LocalizedText name, int yearOfStudy, StudyRhythm rhythm,
            UUID programId, UUID cycleId, UUID specializationId, boolean active) {
        static StudyLevelDto from(StudyLevel l) {
            return new StudyLevelDto(l.getId(), l.getRecordNumber(), l.getCode(), l.getName(), l.getYearOfStudy(), l.getRhythm(),
                    l.getProgram().getId(), l.getCycle().getId(),
                    l.getSpecialization() == null ? null : l.getSpecialization().getId(), l.isActive());
        }
    }

    record NewStudyLevelRequest(@NotBlank @Size(max = 40) String code, @NotBlank String name,
            @NotNull @Min(1) Integer yearOfStudy, @NotNull StudyRhythm rhythm, @NotNull UUID programId,
            @NotNull UUID cycleId, UUID specializationId) {
    }

    record SchoolClassDto(UUID id, Long recordNumber, String code, String name, Integer capacity, UUID studyLevelId, UUID academicYearId,
            UUID siteId, boolean active, UUID headTeacherId, UUID defaultRoomId, String externalId) {
        static SchoolClassDto from(SchoolClass c) {
            return new SchoolClassDto(c.getId(), c.getRecordNumber(), c.getCode(), c.getName(), c.getCapacity(), c.getStudyLevel().getId(),
                    c.getAcademicYear().getId(), c.getSite() == null ? null : c.getSite().getId(), c.isActive(),
                    c.getHeadTeacherId(), c.getDefaultRoom() == null ? null : c.getDefaultRoom().getId(),
                    c.getExternalId());
        }
    }

    record SchoolClassRequest(@NotBlank @Size(max = 40) String code, String name, @Min(1) Integer capacity,
            UUID studyLevelId, UUID academicYearId, UUID siteId, UUID headTeacherId, UUID defaultRoomId,
            @Size(max = 80) String externalId, Boolean active) {
        StructureService.ClassDetails details() {
            return new StructureService.ClassDetails(headTeacherId, defaultRoomId, externalId, active);
        }
    }

    record FeatureToggleDto(String featureKey, Portal portal, boolean enabled, String disabledMessage) {
        static FeatureToggleDto from(FeatureToggle t) {
            return new FeatureToggleDto(t.getFeatureKey(), t.getPortal(), t.isEnabled(), t.getDisabledMessage());
        }
    }
}
