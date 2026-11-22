package tn.tekup.educated.assiduite.setup;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.UUID;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tn.tekup.educated.assiduite.domain.AttendanceSheetRepository;
import tn.tekup.educated.assiduite.domain.AttendanceStatus;
import tn.tekup.educated.assiduite.domain.RequestStatus;
import tn.tekup.educated.assiduite.domain.StudentAbsenceRequest;
import tn.tekup.educated.assiduite.domain.TeacherAttendance;
import tn.tekup.educated.assiduite.service.AbsenceRequestService;
import tn.tekup.educated.assiduite.service.AttendanceService;
import tn.tekup.educated.assiduite.service.AttendanceService.RecordData;
import tn.tekup.educated.assiduite.service.TeacherHoursService;
import tn.tekup.educated.emploidutemps.api.ScheduleDirectory;
import tn.tekup.educated.emploidutemps.api.SessionInfo;
import tn.tekup.educated.parametrage.api.ParametrageDirectory;
import tn.tekup.educated.parametrage.api.SchoolClassInfo;
import tn.tekup.educated.pedagogie.api.TeachingDirectory;
import tn.tekup.educated.scolarite.api.StudentDirectory;
import tn.tekup.educated.shared.security.DemoDataUser;
import tn.tekup.educated.shared.security.EstablishmentDirectory;
import tn.tekup.educated.shared.tenant.TenantContext;

/**
 * Calls for the past sessions of the three demo classes, with some absences and late arrivals, two justification
 * requests and validated teacher hours. The demo teacher's calls of the last week are left to do, and one older
 * one is left past its deadline, so the teacher portal shows every case. Runs once, after the timetables.
 */
@Component
@Order(51)
@ConditionalOnBooleanProperty("educated.bootstrap.demo-extras")
class AssiduiteDemoData implements ApplicationRunner {

    private final EstablishmentDirectory establishments;
    private final AttendanceSheetRepository sheets;
    private final AttendanceService attendance;
    private final AbsenceRequestService absenceRequests;
    private final TeacherHoursService teacherHours;
    private final ScheduleDirectory schedule;
    private final ParametrageDirectory parametrage;
    private final TeachingDirectory teaching;
    private final StudentDirectory students;
    private final TransactionTemplate tx;

    AssiduiteDemoData(EstablishmentDirectory establishments, AttendanceSheetRepository sheets,
            AttendanceService attendance, AbsenceRequestService absenceRequests, TeacherHoursService teacherHours,
            ScheduleDirectory schedule, ParametrageDirectory parametrage, TeachingDirectory teaching,
            StudentDirectory students, PlatformTransactionManager transactionManager) {
        this.establishments = establishments;
        this.sheets = sheets;
        this.attendance = attendance;
        this.absenceRequests = absenceRequests;
        this.teacherHours = teacherHours;
        this.schedule = schedule;
        this.parametrage = parametrage;
        this.teaching = teaching;
        this.students = students;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        establishments.allEstablishmentIds().stream().findFirst().ifPresent(establishmentId ->
                TenantContext.runAs(establishmentId, () -> DemoDataUser.runAs(DemoDataUser.ID, () ->
                        tx.executeWithoutResult(status -> createCalls()))));
    }

    private void createCalls() {
        var year = parametrage.currentAcademicYear().orElse(null);
        UUID demoTeacher = teaching.findTeacherByEmployeeNumber("DEMO-T-001").map(t -> t.id()).orElse(null);
        UUID demoStudent = students.findByMatricule("DEMO-0001").map(s -> s.id()).orElse(null);
        if (year == null || demoTeacher == null || demoStudent == null) {
            return;
        }
        LocalDate today = LocalDate.now();
        LocalDate lastWeek = today.minusDays(7);
        List<SessionInfo> past = new ArrayList<>();
        for (SchoolClassInfo schoolClass : parametrage.schoolClassesOf(year.id())) {
            past.addAll(schedule.sessionsOfClass(schoolClass.id(), year.startDate(), today.minusDays(1)));
        }
        boolean alreadyDone = past.stream().anyMatch(s -> sheets.findBySessionOccurrenceId(s.id()).isPresent());
        if (past.isEmpty() || alreadyDone) {
            return;
        }

        Random random = new Random(2026);
        Map<UUID, Integer> demoStudentSessionsBySubject = new HashMap<>();
        boolean leftOneLate = false;
        List<LocalDate> demoStudentAbsences = new ArrayList<>();
        for (SessionInfo session : past) {
            if (!"SCHEDULED".equals(session.status())) {
                continue;
            }
            boolean demoTeachers = demoTeacher.equals(session.teacherId());
            if (demoTeachers && session.date().isAfter(lastWeek)) {
                continue; // still to do in the teacher portal
            }
            if (demoTeachers && !leftOneLate && session.date().isAfter(lastWeek.minusDays(7))) {
                leftOneLate = true;
                continue; // past the 48 h deadline: the teacher must contact the scolarité
            }
            List<RecordData> changes = new ArrayList<>();
            for (UUID studentId : students.studentIdsInClass(session.schoolClassId())) {
                AttendanceStatus status = AttendanceStatus.PRESENT;
                if (studentId.equals(demoStudent)) {
                    int count = demoStudentSessionsBySubject.merge(session.subjectId(), 1, Integer::sum);
                    status = demoStudentStatus(count, session);
                    if (status == AttendanceStatus.ABSENT) {
                        demoStudentAbsences.add(session.date());
                    }
                } else {
                    int roll = random.nextInt(100);
                    status = roll < 7 ? AttendanceStatus.ABSENT : roll < 11 ? AttendanceStatus.LATE
                            : AttendanceStatus.PRESENT;
                }
                if (status != AttendanceStatus.PRESENT) {
                    changes.add(new RecordData(studentId, status, status == AttendanceStatus.LATE ? 10 : null, null));
                }
            }
            attendance.openSheet(session.id(), null);
            attendance.saveRecords(session.id(), null, changes);
            attendance.confirm(session.id(), null);
        }

        // The demo student justified the first absence (approved) and asked for the latest one (pending).
        if (demoStudentAbsences.size() >= 2) {
            LocalDate first = demoStudentAbsences.stream().min(LocalDate::compareTo).orElseThrow();
            StudentAbsenceRequest approved = absenceRequests.submit(demoStudent, first.atTime(8, 0),
                    first.atTime(18, 0), "Rendez-vous médical (certificat fourni à la scolarité)", null);
            absenceRequests.review(approved.getId(), RequestStatus.APPROVED);
            LocalDate latest = demoStudentAbsences.stream().max(LocalDate::compareTo).orElseThrow();
            absenceRequests.submit(demoStudent, latest.atTime(8, 0), latest.atTime(18, 0),
                    "Panne de transport, attestation de la société jointe", null);
        }

        // Hours of September and October are validated, so teacher payments can be prepared.
        LocalDate endOfOctober = LocalDate.of(year.startDate().getYear(), 10, 31);
        for (SessionInfo session : past) {
            if (session.teacherId() == null || session.date().isAfter(endOfOctober)) {
                continue;
            }
            for (TeacherAttendance hours : teacherHours.hoursOf(session.teacherId(), session.date(), session.date())) {
                if (!hours.isValidated() && hours.getSessionOccurrenceId().equals(session.id())) {
                    teacherHours.validate(hours.getId());
                }
            }
        }
    }

    /**
     * The demo student misses the third session of every subject and the seventh Monday session (so one subject is
     * above the 10 % "at risk" threshold), and is late to the fifth session of every subject.
     */
    private static AttendanceStatus demoStudentStatus(int sessionNumber, SessionInfo session) {
        if (sessionNumber == 3 || (sessionNumber == 7 && session.date().getDayOfWeek() == java.time.DayOfWeek.MONDAY)) {
            return AttendanceStatus.ABSENT;
        }
        return sessionNumber == 5 ? AttendanceStatus.LATE : AttendanceStatus.PRESENT;
    }
}
