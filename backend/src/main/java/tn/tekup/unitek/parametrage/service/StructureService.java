package tn.tekup.unitek.parametrage.service;

import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.parametrage.domain.AcademicYearRepository;
import tn.tekup.unitek.parametrage.domain.Cycle;
import tn.tekup.unitek.parametrage.domain.CycleRepository;
import tn.tekup.unitek.parametrage.domain.Diploma;
import tn.tekup.unitek.parametrage.domain.DiplomaRepository;
import tn.tekup.unitek.parametrage.domain.Room;
import tn.tekup.unitek.parametrage.domain.RoomRepository;
import tn.tekup.unitek.parametrage.domain.RoomType;
import tn.tekup.unitek.parametrage.domain.Program;
import tn.tekup.unitek.parametrage.domain.ProgramRepository;
import tn.tekup.unitek.parametrage.domain.SchoolClass;
import tn.tekup.unitek.parametrage.domain.SchoolClassRepository;
import tn.tekup.unitek.parametrage.domain.SiteRepository;
import tn.tekup.unitek.parametrage.domain.Specialization;
import tn.tekup.unitek.parametrage.domain.SpecializationRepository;
import tn.tekup.unitek.parametrage.domain.StudyLevel;
import tn.tekup.unitek.parametrage.domain.StudyLevelRepository;
import tn.tekup.unitek.parametrage.domain.StudyRhythm;
import tn.tekup.unitek.shared.domain.LocalizedText;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/** Diplomas, programs, cycles, specializations, study levels and classes. */
@Service
@Transactional
public class StructureService {

    private final CycleRepository cycles;
    private final ProgramRepository programs;
    private final SpecializationRepository specializations;
    private final StudyLevelRepository studyLevels;
    private final SchoolClassRepository schoolClasses;
    private final AcademicYearRepository academicYears;
    private final SiteRepository sites;
    private final DiplomaRepository diplomas;
    private final RoomRepository rooms;

    public StructureService(CycleRepository cycles, ProgramRepository programs,
            SpecializationRepository specializations, StudyLevelRepository studyLevels,
            SchoolClassRepository schoolClasses, AcademicYearRepository academicYears, SiteRepository sites,
            DiplomaRepository diplomas, RoomRepository rooms) {
        this.cycles = cycles;
        this.programs = programs;
        this.specializations = specializations;
        this.studyLevels = studyLevels;
        this.schoolClasses = schoolClasses;
        this.academicYears = academicYears;
        this.sites = sites;
        this.diplomas = diplomas;
        this.rooms = rooms;
    }

    public Cycle updateCycle(UUID id, String code, String name, Integer durationYears) {
        Cycle cycle = cycles.findById(id).orElseThrow(() -> new NotFoundException("Cycle", id));
        cycle.setCode(code);
        cycle.setName(LocalizedText.of(name));
        cycle.setDurationYears(durationYears);
        return cycle;
    }

    /** A room's fields; the building is optional. */
    public record RoomData(String code, String name, Integer capacity, RoomType roomType, Integer floor,
            String equipment, Boolean active) {
    }

    @Transactional(readOnly = true)
    public List<Room> rooms() {
        return rooms.findAll(Sort.by("code"));
    }

    public Room createRoom(RoomData data) {
        return rooms.save(applyRoom(new Room(), data));
    }

    public Room updateRoom(UUID id, RoomData data) {
        return applyRoom(rooms.findById(id).orElseThrow(() -> new NotFoundException("Room", id)), data);
    }

    private Room applyRoom(Room room, RoomData data) {
        String code = data.code().trim();
        boolean taken = rooms.findAllByOrderByCode().stream()
                .anyMatch(r -> r.getCode().equalsIgnoreCase(code) && !r.getId().equals(room.getId()));
        if (taken) {
            throw new BusinessRuleException("room.duplicate", "Room " + code + " already exists.");
        }
        room.setCode(code);
        room.setName(data.name());
        room.setCapacity(data.capacity());
        room.setRoomType(data.roomType() == null ? RoomType.CLASSROOM : data.roomType());
        room.setFloor(data.floor());
        room.setEquipment(data.equipment());
        room.setActive(data.active() == null || data.active());
        return room;
    }

    @Transactional(readOnly = true)
    public List<Cycle> cycles() {
        return cycles.findAllByOrderByCode();
    }

    public Cycle createCycle(String code, String name, Integer durationYears) {
        Cycle cycle = new Cycle();
        cycle.setCode(code);
        cycle.setName(LocalizedText.of(name));
        cycle.setDurationYears(durationYears);
        return cycles.save(cycle);
    }

    @Transactional(readOnly = true)
    public List<Program> programs() {
        return programs.findAllByOrderByCode();
    }

    public Program createProgram(String code, String name, UUID diplomaId) {
        Program program = new Program();
        program.setActive(true);
        return updateProgram(program, code, name, diplomaId);
    }

    public Program updateProgram(UUID id, String code, String name, UUID diplomaId) {
        return updateProgram(programs.findById(id).orElseThrow(() -> new NotFoundException("Program", id)), code, name,
                diplomaId);
    }

    private Program updateProgram(Program program, String code, String name, UUID diplomaId) {
        program.setCode(code);
        program.setName(LocalizedText.of(name));
        program.setDiploma(diplomaId == null ? null
                : diplomas.findById(diplomaId).orElseThrow(() -> new NotFoundException("Diploma", diplomaId)));
        return programs.save(program);
    }

    @Transactional(readOnly = true)
    public List<Diploma> diplomas() {
        return diplomas.findAllByOrderByCode();
    }

    public Diploma createDiploma(String code, String name) {
        return updateDiploma(new Diploma(), code, name);
    }

    public Diploma updateDiploma(UUID id, String code, String name) {
        return updateDiploma(diplomas.findById(id).orElseThrow(() -> new NotFoundException("Diploma", id)), code, name);
    }

    private Diploma updateDiploma(Diploma diploma, String code, String name) {
        String trimmed = code.trim();
        if (diplomas.findAllByCodeIgnoreCase(trimmed).stream().anyMatch(d -> !d.getId().equals(diploma.getId()))) {
            throw new BusinessRuleException("diploma.codeTaken", "Un diplôme porte déjà le code " + trimmed + ".");
        }
        diploma.setCode(trimmed);
        diploma.setName(name.trim());
        Diploma saved = diplomas.save(diploma);
        // The filières keep the diploma's title, so a renamed diploma is renamed on them too.
        programs.findAll().stream().filter(p -> p.getDiploma() != null && p.getDiploma().getId().equals(saved.getId()))
                .forEach(p -> p.setDiploma(saved));
        return saved;
    }

    @Transactional(readOnly = true)
    public List<Specialization> specializations() {
        return specializations.findAllByOrderByCode();
    }

    public Specialization createSpecialization(String code, String name, UUID programId) {
        return updateSpecialization(new Specialization(), code, name, programId, true);
    }

    public Specialization updateSpecialization(UUID id, String code, String name, UUID programId, boolean active) {
        return updateSpecialization(
                specializations.findById(id).orElseThrow(() -> new NotFoundException("Specialization", id)), code, name,
                programId, active);
    }

    private Specialization updateSpecialization(Specialization specialization, String code, String name,
            UUID programId, boolean active) {
        specialization.setCode(code.trim());
        specialization.setName(LocalizedText.of(name.trim()));
        specialization.setProgram(programs.findById(programId).orElseThrow(() -> new NotFoundException("Program", programId)));
        specialization.setActive(active);
        return specializations.save(specialization);
    }

    @Transactional(readOnly = true)
    public List<StudyLevel> studyLevels() {
        return studyLevels.findAllByOrderByCode();
    }

    public StudyLevel createStudyLevel(String code, String name, int yearOfStudy, StudyRhythm rhythm, UUID programId,
            UUID cycleId, UUID specializationId) {
        StudyLevel level = new StudyLevel();
        level.setActive(true);
        return updateStudyLevel(level, code, name, yearOfStudy, rhythm, programId, cycleId, specializationId);
    }

    public StudyLevel updateStudyLevel(UUID id, String code, String name, int yearOfStudy, StudyRhythm rhythm,
            UUID programId, UUID cycleId, UUID specializationId) {
        return updateStudyLevel(studyLevels.findById(id).orElseThrow(() -> new NotFoundException("StudyLevel", id)),
                code, name, yearOfStudy, rhythm, programId, cycleId, specializationId);
    }

    private StudyLevel updateStudyLevel(StudyLevel level, String code, String name, int yearOfStudy,
            StudyRhythm rhythm, UUID programId, UUID cycleId, UUID specializationId) {
        level.setCode(code);
        level.setName(LocalizedText.of(name));
        level.setYearOfStudy(yearOfStudy);
        level.setRhythm(rhythm);
        level.setProgram(programs.findById(programId).orElseThrow(() -> new NotFoundException("Program", programId)));
        level.setCycle(cycles.findById(cycleId).orElseThrow(() -> new NotFoundException("Cycle", cycleId)));
        level.setSpecialization(specializationId == null ? null : specializations.findById(specializationId)
                .orElseThrow(() -> new NotFoundException("Specialization", specializationId)));
        return studyLevels.save(level);
    }

    @Transactional(readOnly = true)
    public List<SchoolClass> schoolClasses(UUID academicYearId, UUID studyLevelId) {
        if (studyLevelId == null) {
            return schoolClasses.findAllByAcademicYear_IdOrderByCode(academicYearId);
        }
        return schoolClasses.findAllByAcademicYear_IdAndStudyLevel_IdOrderByCode(academicYearId, studyLevelId);
    }

    public SchoolClass createSchoolClass(String code, String name, Integer capacity, UUID studyLevelId,
            UUID academicYearId, UUID siteId) {
        SchoolClass schoolClass = new SchoolClass();
        schoolClass.setActive(true);
        schoolClass.setStudyLevel(studyLevels.findById(studyLevelId)
                .orElseThrow(() -> new NotFoundException("StudyLevel", studyLevelId)));
        schoolClass.setAcademicYear(academicYears.findById(academicYearId)
                .orElseThrow(() -> new NotFoundException("AcademicYear", academicYearId)));
        return updateSchoolClass(schoolClass, code, name, capacity, siteId);
    }

    /** The details of a class: head teacher, default room, external identifier and whether it is active. */
    public record ClassDetails(UUID headTeacherId, UUID defaultRoomId, String externalId, Boolean active) {
    }

    @Transactional(readOnly = true)
    public SchoolClass schoolClass(UUID id) {
        return schoolClasses.findById(id).orElseThrow(() -> new NotFoundException("SchoolClass", id));
    }

    /** Sets the details of a class; a null `active` keeps it as it is. */
    public SchoolClass setDetails(UUID id, ClassDetails details) {
        SchoolClass schoolClass = schoolClass(id);
        schoolClass.setHeadTeacherId(details.headTeacherId());
        schoolClass.setDefaultRoom(details.defaultRoomId() == null ? null : rooms.findById(details.defaultRoomId())
                .orElseThrow(() -> new NotFoundException("Room", details.defaultRoomId())));
        schoolClass.setExternalId(details.externalId() == null || details.externalId().isBlank() ? null
                : details.externalId().trim());
        if (details.active() != null) {
            schoolClass.setActive(details.active());
        }
        return schoolClass;
    }

    public SchoolClass updateSchoolClass(UUID id, String code, String name, Integer capacity, UUID siteId) {
        SchoolClass schoolClass = schoolClasses.findById(id).orElseThrow(() -> new NotFoundException("SchoolClass", id));
        return updateSchoolClass(schoolClass, code, name, capacity, siteId);
    }

    private SchoolClass updateSchoolClass(SchoolClass schoolClass, String code, String name, Integer capacity, UUID siteId) {
        schoolClass.setCode(code);
        schoolClass.setName(name);
        schoolClass.setCapacity(capacity);
        schoolClass.setSite(siteId == null ? null
                : sites.findById(siteId).orElseThrow(() -> new NotFoundException("Site", siteId)));
        return schoolClasses.save(schoolClass);
    }
}
