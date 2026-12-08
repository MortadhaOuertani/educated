package tn.tekup.unitek.parametrage.api;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.parametrage.domain.AcademicPeriod;
import tn.tekup.unitek.parametrage.domain.AcademicPeriodRepository;
import tn.tekup.unitek.parametrage.domain.AcademicYear;
import tn.tekup.unitek.parametrage.domain.AcademicYearRepository;
import tn.tekup.unitek.parametrage.domain.Department;
import tn.tekup.unitek.parametrage.domain.DepartmentRepository;
import tn.tekup.unitek.parametrage.domain.ProgramRepository;
import tn.tekup.unitek.parametrage.domain.Room;
import tn.tekup.unitek.parametrage.domain.RoomRepository;
import tn.tekup.unitek.parametrage.domain.SchoolClass;
import tn.tekup.unitek.parametrage.domain.SchoolClassRepository;
import tn.tekup.unitek.parametrage.domain.StudyLevelRepository;

/** Read-only lookups other modules use to check the ids they store. */
@Service
@Transactional(readOnly = true)
public class ParametrageDirectory {

    private final SchoolClassRepository schoolClasses;
    private final StudyLevelRepository studyLevels;
    private final AcademicYearRepository academicYears;
    private final ProgramRepository programs;
    private final AcademicPeriodRepository periods;
    private final RoomRepository rooms;
    private final DepartmentRepository departments;

    ParametrageDirectory(SchoolClassRepository schoolClasses, StudyLevelRepository studyLevels,
            AcademicYearRepository academicYears, ProgramRepository programs, AcademicPeriodRepository periods,
            RoomRepository rooms, DepartmentRepository departments) {
        this.departments = departments;
        this.schoolClasses = schoolClasses;
        this.studyLevels = studyLevels;
        this.academicYears = academicYears;
        this.programs = programs;
        this.periods = periods;
        this.rooms = rooms;
    }

    public Optional<SchoolClassInfo> findSchoolClass(UUID id) {
        return schoolClasses.findById(id).map(ParametrageDirectory::toInfo);
    }

    public List<SchoolClassInfo> schoolClassesOf(UUID academicYearId) {
        return schoolClasses.findAllByAcademicYear_IdOrderByCode(academicYearId).stream()
                .map(ParametrageDirectory::toInfo)
                .toList();
    }

    public Optional<AcademicYearInfo> currentAcademicYear() {
        return academicYears.findFirstByCurrentTrue().map(ParametrageDirectory::toInfo);
    }

    /** Every academic year, the latest first. */
    public List<AcademicYearInfo> academicYears() {
        return academicYears.findAll().stream().map(ParametrageDirectory::toInfo)
                .sorted(java.util.Comparator.comparing(AcademicYearInfo::startDate).reversed()).toList();
    }

    /** The academic year a day falls in. */
    public Optional<AcademicYearInfo> academicYearOn(java.time.LocalDate day) {
        return academicYears().stream()
                .filter(y -> !day.isBefore(y.startDate()) && !day.isAfter(y.endDate())).findFirst();
    }

    public List<DepartmentInfo> departments() {
        return departments.findAllByOrderByCode().stream().map(ParametrageDirectory::toInfo).toList();
    }

    public Optional<DepartmentInfo> findDepartment(UUID id) {
        return departments.findById(id).map(ParametrageDirectory::toInfo);
    }

    private static DepartmentInfo toInfo(Department d) {
        return new DepartmentInfo(d.getId(), d.getCode(), d.getName() == null ? d.getCode() : d.getName().fr());
    }

    public Optional<AcademicYearInfo> findAcademicYear(UUID id) {
        return academicYears.findById(id).map(ParametrageDirectory::toInfo);
    }

    public boolean studyLevelExists(UUID id) {
        return id != null && studyLevels.existsById(id);
    }

    /** The code of a study level (ING-4-S-INFO), to name what is made for it. */
    public Optional<String> studyLevelCode(UUID id) {
        return id == null ? Optional.empty() : studyLevels.findById(id).map(level -> level.getCode());
    }

    public Optional<StudyLevelInfo> findStudyLevel(UUID id) {
        return id == null ? Optional.empty() : studyLevels.findById(id).map(ParametrageDirectory::toInfo);
    }

    /** The active study levels, in study order (what a candidate can apply for). */
    public List<StudyLevelInfo> activeStudyLevels() {
        return studyLevels.findAll().stream().filter(l -> l.isActive())
                .sorted(java.util.Comparator.comparing((tn.tekup.unitek.parametrage.domain.StudyLevel l) ->
                        l.getYearOfStudy() == null ? 0 : l.getYearOfStudy()).thenComparing(l -> l.getCode()))
                .map(ParametrageDirectory::toInfo).toList();
    }

    public boolean programExists(UUID id) {
        return id != null && programs.existsById(id);
    }

    public Optional<AcademicPeriodInfo> findAcademicPeriod(UUID id) {
        return periods.findById(id).map(ParametrageDirectory::toInfo);
    }

    /** Every semester of every academic year (to find the one holding a day). */
    public List<AcademicPeriodInfo> allPeriods() {
        return periods.findAll().stream().map(ParametrageDirectory::toInfo).toList();
    }

    public List<AcademicPeriodInfo> periodsOf(UUID academicYearId) {
        return periods.findAllByAcademicYear_IdOrderByOrderIndex(academicYearId).stream()
                .map(ParametrageDirectory::toInfo)
                .toList();
    }

    public List<RoomInfo> rooms() {
        return rooms.findAllByOrderByCode().stream().filter(Room::isActive).map(ParametrageDirectory::toInfo).toList();
    }

    public Optional<RoomInfo> findRoom(UUID id) {
        return rooms.findById(id).map(ParametrageDirectory::toInfo);
    }

    private static AcademicPeriodInfo toInfo(AcademicPeriod p) {
        return new AcademicPeriodInfo(p.getId(), p.getCode(), p.getName() == null ? p.getCode() : p.getName().fr(),
                p.getOrderIndex() == null ? 0 : p.getOrderIndex(), p.getStartDate(), p.getEndDate(),
                p.getAcademicYear().getId());
    }

    private static StudyLevelInfo toInfo(tn.tekup.unitek.parametrage.domain.StudyLevel l) {
        return new StudyLevelInfo(l.getId(), l.getCode(), l.getName() == null ? l.getCode() : l.getName().fr(),
                l.getProgram() == null ? null : l.getProgram().getId(), l.getRhythm() == null ? null : l.getRhythm().name(),
                l.getYearOfStudy());
    }

    private static RoomInfo toInfo(Room r) {
        return new RoomInfo(r.getId(), r.getCode(), r.getName(), r.getCapacity(),
                r.getRoomType() == null ? null : r.getRoomType().name());
    }

    private static SchoolClassInfo toInfo(SchoolClass c) {
        return new SchoolClassInfo(c.getId(), c.getCode(), c.getName(), c.getStudyLevel().getId(),
                c.getAcademicYear().getId());
    }

    private static AcademicYearInfo toInfo(AcademicYear y) {
        return new AcademicYearInfo(y.getId(), y.getCode(), y.getStartDate(), y.getEndDate());
    }
}
