package tn.tekup.educated.examens.setup;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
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
import tn.tekup.educated.examens.domain.ExamSession;
import tn.tekup.educated.examens.domain.ExamSessionRepository;
import tn.tekup.educated.examens.domain.ExamSessionType;
import tn.tekup.educated.examens.domain.GradeGrid;
import tn.tekup.educated.examens.domain.GradeReason;
import tn.tekup.educated.examens.domain.InvigilationRole;
import tn.tekup.educated.examens.service.ExamService;
import tn.tekup.educated.examens.service.ExamService.ExamData;
import tn.tekup.educated.examens.service.ExamService.InvigilatorData;
import tn.tekup.educated.examens.service.ExamService.RoomData;
import tn.tekup.educated.examens.service.GradeService;
import tn.tekup.educated.examens.service.GradeService.GradeData;
import tn.tekup.educated.examens.service.ReportCardService;
import tn.tekup.educated.parametrage.api.AcademicPeriodInfo;
import tn.tekup.educated.parametrage.api.ParametrageDirectory;
import tn.tekup.educated.parametrage.api.RoomInfo;
import tn.tekup.educated.parametrage.api.SchoolClassInfo;
import tn.tekup.educated.pedagogie.api.TeachingAssignmentInfo;
import tn.tekup.educated.pedagogie.api.TeachingDirectory;
import tn.tekup.educated.scolarite.api.StudentDirectory;
import tn.tekup.educated.shared.domain.AssessmentType;
import tn.tekup.educated.shared.security.DemoDataUser;
import tn.tekup.educated.shared.security.EstablishmentDirectory;
import tn.tekup.educated.shared.tenant.TenantContext;

/**
 * First-semester test grades (published, except two grids left for the demo teacher to fill), provisional report
 * cards of the two fifth-year classes and a published January exam calendar with rooms and invigilators.
 */
@Component
@Order(61)
@ConditionalOnBooleanProperty("educated.bootstrap.demo-extras")
class ExamensDemoData implements ApplicationRunner {

    private static final String DEMO_TEACHER = "DEMO-T-001";

    private final EstablishmentDirectory establishments;
    private final ExamSessionRepository examSessions;
    private final ExamService exams;
    private final GradeService grades;
    private final ReportCardService reportCards;
    private final ParametrageDirectory parametrage;
    private final TeachingDirectory teaching;
    private final StudentDirectory students;
    private final TransactionTemplate tx;

    ExamensDemoData(EstablishmentDirectory establishments, ExamSessionRepository examSessions, ExamService exams,
            GradeService grades, ReportCardService reportCards, ParametrageDirectory parametrage,
            TeachingDirectory teaching, StudentDirectory students, PlatformTransactionManager transactionManager) {
        this.establishments = establishments;
        this.examSessions = examSessions;
        this.exams = exams;
        this.grades = grades;
        this.reportCards = reportCards;
        this.parametrage = parametrage;
        this.teaching = teaching;
        this.students = students;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        establishments.allEstablishmentIds().stream().findFirst().ifPresent(establishmentId ->
                TenantContext.runAs(establishmentId, () -> DemoDataUser.runAs(DemoDataUser.ID, () ->
                        tx.executeWithoutResult(status -> createExtras()))));
    }

    private void createExtras() {
        var year = parametrage.currentAcademicYear().orElse(null);
        UUID demoTeacher = teaching.findTeacherByEmployeeNumber(DEMO_TEACHER).map(t -> t.id()).orElse(null);
        if (year == null || demoTeacher == null || !examSessions.findAllByOrderByStartDateDesc().isEmpty()) {
            return;
        }
        AcademicPeriodInfo s1 = parametrage.periodsOf(year.id()).stream().findFirst().orElse(null);
        if (s1 == null) {
            return;
        }
        Map<String, SchoolClassInfo> classes = new HashMap<>();
        parametrage.schoolClassesOf(year.id()).forEach(c -> classes.put(c.code(), c));
        SchoolClassInfo classB = classes.get("ING-5-S-GLSI-B");
        SchoolClassInfo classA = classes.get("ING-5-S-GLSI-A");
        SchoolClassInfo class4 = classes.get("ING-4-S-INFO-A");
        if (classB == null || classA == null || class4 == null) {
            return;
        }

        Random random = new Random(42);
        for (SchoolClassInfo schoolClass : List.of(classB, classA, class4)) {
            for (TeachingAssignmentInfo assignment : teaching.assignmentsOfClass(schoolClass.id())) {
                boolean demoGrid = demoTeacher.equals(assignment.teacherId());
                if (demoGrid && schoolClass == classA) {
                    continue; // left for the demo teacher to open and fill
                }
                GradeGrid grid = grades.openGrid(assignment.id(), s1.id(), AssessmentType.TEST, null);
                List<GradeData> marks = new ArrayList<>();
                List<UUID> classStudents = students.studentIdsInClass(schoolClass.id());
                for (int i = 0; i < classStudents.size(); i++) {
                    if (demoGrid && schoolClass == class4 && i >= classStudents.size() / 2) {
                        break; // half filled: the demo teacher finishes it
                    }
                    if (random.nextInt(25) == 0) {
                        marks.add(new GradeData(classStudents.get(i), null, GradeReason.JUSTIFIED_ABSENCE, null));
                    } else {
                        double score = 7 + random.nextInt(25) * 0.5;
                        marks.add(new GradeData(classStudents.get(i), BigDecimal.valueOf(score), null, null));
                    }
                }
                grades.saveGrades(grid.getId(), null, marks);
                if (demoGrid && schoolClass == class4) {
                    continue;
                }
                grades.confirm(grid.getId(), null);
                grades.publish(grid.getId());
            }
        }
        reportCards.generate(classB.id(), s1.id());
        reportCards.publish(classB.id(), s1.id());
        reportCards.generate(classA.id(), s1.id());

        createExamCalendar(s1, classB, classA, class4, demoTeacher);
    }

    /** January main session: every EXAM of the semester, one per half-day, in the amphitheatre or room B-215. */
    private void createExamCalendar(AcademicPeriodInfo s1, SchoolClassInfo classB, SchoolClassInfo classA,
            SchoolClassInfo class4, UUID demoTeacher) {
        ExamSession session = exams.createSession("Session principale S1", ExamSessionType.MAIN, s1.id(),
                LocalDate.of(2027, 1, 11), LocalDate.of(2027, 1, 22));
        UUID amphi = roomId("AMPHI-A");
        UUID room4 = roomId("B-215");
        LocalDate day = LocalDate.of(2027, 1, 11);
        boolean morning = true;

        // Fifth year: classes A and B sit the same exam together in the amphitheatre.
        Map<UUID, TeachingAssignmentInfo> fifthYearSubjects = new HashMap<>();
        for (TeachingAssignmentInfo a : teaching.assignmentsOfClass(classB.id())) {
            fifthYearSubjects.putIfAbsent(a.studyPlanSubjectId(), a);
        }
        List<ExamSlot> slots = new ArrayList<>();
        for (TeachingAssignmentInfo a : fifthYearSubjects.values()) {
            if (hasExam(a)) {
                slots.add(new ExamSlot(a, List.of(classB.id(), classA.id()), amphi));
            }
        }
        for (TeachingAssignmentInfo a : teaching.assignmentsOfClass(class4.id())) {
            if (hasExam(a)) {
                slots.add(new ExamSlot(a, List.of(class4.id()), room4));
            }
        }
        List<UUID> invigilators = new ArrayList<>();
        invigilators.add(demoTeacher);
        teaching.assignmentsOfClass(classB.id()).stream().map(TeachingAssignmentInfo::teacherId)
                .filter(id -> id != null && !id.equals(demoTeacher)).distinct().forEach(invigilators::add);

        for (int i = 0; i < slots.size(); i++) {
            ExamSlot slot = slots.get(i);
            LocalTime start = morning ? LocalTime.of(9, 0) : LocalTime.of(14, 0);
            List<RoomData> rooms = new ArrayList<>();
            for (UUID classId : slot.classIds()) {
                rooms.add(new RoomData(slot.roomId(), classId, students.studentIdsInClass(classId).size()));
            }
            UUID head = invigilators.get(i % invigilators.size());
            UUID second = invigilators.get((i + 1) % invigilators.size());
            List<InvigilatorData> watchers = new ArrayList<>();
            watchers.add(new InvigilatorData(head, slot.roomId(), InvigilationRole.HEAD_INVIGILATOR));
            if (!second.equals(head)) {
                watchers.add(new InvigilatorData(second, slot.roomId(), InvigilationRole.INVIGILATOR));
            }
            exams.createExam(session.getId(), new ExamData(slot.assignment().studyPlanSubjectId(), AssessmentType.EXAM,
                    day, start, start.plusMinutes(90), slot.classIds(), rooms, watchers));
            if (!morning) {
                day = day.plusDays(day.getDayOfWeek().getValue() == 5 ? 3 : 1);
            }
            morning = !morning;
        }
        exams.publish(session.getId());
    }

    private record ExamSlot(TeachingAssignmentInfo assignment, List<UUID> classIds, UUID roomId) {
    }

    private boolean hasExam(TeachingAssignmentInfo assignment) {
        return teaching.findStudyPlanSubject(assignment.studyPlanSubjectId())
                .map(subject -> subject.weights().containsKey(AssessmentType.EXAM)).orElse(false);
    }

    private UUID roomId(String code) {
        return parametrage.rooms().stream().filter(r -> code.equals(r.code())).findFirst().map(RoomInfo::id)
                .orElse(null);
    }
}
