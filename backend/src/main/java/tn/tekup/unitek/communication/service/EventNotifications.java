package tn.tekup.unitek.communication.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import tn.tekup.unitek.assiduite.api.AbsencesRecorded;
import tn.tekup.unitek.communication.domain.NotificationType;
import tn.tekup.unitek.emploidutemps.api.SessionCancelled;
import tn.tekup.unitek.emploidutemps.api.SessionScheduled;
import tn.tekup.unitek.examens.api.ExamCalendarPublished;
import tn.tekup.unitek.examens.api.GradesPublished;
import tn.tekup.unitek.examens.api.ReportCardsPublished;
import tn.tekup.unitek.finances.api.PaymentReceived;
import tn.tekup.unitek.finances.api.PaymentReminderSent;
import tn.tekup.unitek.finances.api.TeacherFeesReady;
import tn.tekup.unitek.finances.api.TeacherStatementAnswered;
import tn.tekup.unitek.finances.api.TeacherStatementChanged;
import tn.tekup.unitek.shared.security.Operation;
import tn.tekup.unitek.pedagogie.api.MakeUpConfirmed;
import tn.tekup.unitek.pedagogie.api.TeachingAssignmentInfo;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;
import tn.tekup.unitek.scolarite.api.DocumentRequestStatusChanged;
import tn.tekup.unitek.scolarite.api.PreRegistrationSubmitted;
import tn.tekup.unitek.scolarite.api.SanctionIssued;
import tn.tekup.unitek.scolarite.api.StudentDirectory;
import tn.tekup.unitek.administration.api.AccountDirectory;
import tn.tekup.unitek.shared.events.WorkSubmitted;
import tn.tekup.unitek.shared.domain.PersonType;
import tn.tekup.unitek.shared.tenant.TenantContext;
import tn.tekup.unitek.stages.api.InternshipAuthorizationRequested;
import tn.tekup.unitek.stages.api.InternshipStatusChanged;
import tn.tekup.unitek.stages.api.InternshipsAssigned;

/**
 * Turns what happens in the other modules into notifications. Each listener runs after the other module's
 * transaction is committed, in its own transaction, inside the establishment the event belongs to.
 */
@Component
class EventNotifications {

    private final NotificationService notifications;
    private final StudentDirectory students;
    private final TeachingDirectory teaching;
    private final AccountDirectory accounts;
    private final LiveUpdates live;

    EventNotifications(NotificationService notifications, StudentDirectory students, TeachingDirectory teaching,
            AccountDirectory accounts, LiveUpdates live) {
        this.notifications = notifications;
        this.students = students;
        this.teaching = teaching;
        this.accounts = accounts;
        this.live = live;
    }

    /** What the staff's back office receives live when there is new work to handle (event "work"). */
    record LiveWork(String kind, UUID id, String label) {
    }

    private static final Map<String, String> WORK_LABEL = Map.of(
            "DocumentRequest", "Nouvelle demande de document",
            "Internship", "Nouveau stage déclaré",
            "StudentAbsenceRequest", "Nouveau justificatif d'absence",
            "MakeUpRequest", "Nouvelle demande de rattrapage",
            "TeacherPayment", "Un enseignant a répondu à sa fiche d'honoraires",
            "TeacherStatement", "Un enseignant a répondu à son état de réalisation",
            "TeacherStatementRead", "Un enseignant a lu le rappel de son état de réalisation");

    /** Tells the staff live that a student or a teacher sent something to handle; nothing is stored. */
    @TransactionalEventListener
    void on(WorkSubmitted e) {
        TenantContext.runAs(e.establishmentId(), () -> live.sendAfterCommit(
                accounts.usersOfEstablishment(PersonType.STAFF), "work",
                new LiveWork(e.kind(), e.id(), WORK_LABEL.getOrDefault(e.kind(), "Nouvelle demande"))));
    }

    /**
     * A candidate applied: everyone who handles pre-registrations is told (stored, with a link to the list). On its own
     * thread: in September hundreds apply at once, and the request must not hold its connection while this writes.
     */
    @org.springframework.scheduling.annotation.Async
    @TransactionalEventListener
    void on(PreRegistrationSubmitted e) {
        TenantContext.runAs(e.establishmentId(), () -> {
            List<UUID> staff = accounts.staffAllowedTo("PreRegistrationRequest", Operation.WRITE);
            notifications.notifyUsersAfterCommit(staff, NotificationType.REQUEST, "Nouvelle préinscription",
                    e.fullName() + " a envoyé une préinscription (dossier n° " + e.fileNumber() + ").",
                    "PreRegistrationRequest", e.requestId(), "/preinscriptions");
            live.sendAfterCommit(staff, "work", new LiveWork("PreRegistrationRequest", e.requestId(),
                    "Nouvelle préinscription"));
        });
    }

    @TransactionalEventListener
    void on(DocumentRequestStatusChanged e) {
        toStudents(e.establishmentId(), List.of(e.studentId()), NotificationType.DOCUMENT, "Demande de document",
                "Votre demande est maintenant : " + documentStatus(e.status()) + ".", "DocumentRequest", e.requestId());
    }

    @TransactionalEventListener
    void on(SanctionIssued e) {
        toStudents(e.establishmentId(), List.of(e.studentId()), NotificationType.OTHER, "Sanction",
                "Une sanction a été enregistrée dans votre dossier.", "Sanction", e.sanctionId());
    }

    @TransactionalEventListener
    void on(AbsencesRecorded e) {
        String subject = subjectName(e.establishmentId(), e.teachingAssignmentId());
        toStudents(e.establishmentId(), e.absentStudentIds(), NotificationType.ABSENCE, "Absence",
                "Vous avez été marqué(e) absent(e) en " + subject + " le " + day(e.date()) + ".", "Session", e.sessionId());
        toStudents(e.establishmentId(), e.lateStudentIds(), NotificationType.ABSENCE, "Retard",
                "Vous avez été marqué(e) en retard en " + subject + " le " + day(e.date()) + ".", "Session", e.sessionId());
    }

    @TransactionalEventListener
    void on(SessionScheduled e) {
        String subject = subjectName(e.establishmentId(), e.teachingAssignmentId());
        toClass(e.establishmentId(), e.schoolClassId(), NotificationType.OTHER, "Séance de rattrapage",
                subject + " : séance le " + day(e.date()) + " à " + hour(e.startTime()) + ".", "Session", e.sessionId());
    }

    @TransactionalEventListener
    void on(SessionCancelled e) {
        String subject = subjectName(e.establishmentId(), e.teachingAssignmentId());
        String reason = e.reason() == null || e.reason().isBlank() ? "" : " (" + e.reason() + ")";
        toClass(e.establishmentId(), e.schoolClassId(), NotificationType.OTHER, "Séance annulée",
                subject + " : la séance du " + day(e.date()) + " est annulée" + reason + ".", "Session", e.sessionId());
    }

    @TransactionalEventListener
    void on(MakeUpConfirmed e) {
        TenantContext.runAs(e.establishmentId(), () -> teaching.findAssignment(e.teachingAssignmentId())
                .map(TeachingAssignmentInfo::teacherId)
                .ifPresent(teacherId -> notifyInNewTransaction(PersonType.TEACHER, List.of(teacherId),
                        NotificationType.REQUEST, "Rattrapage confirmé",
                        "Votre séance de rattrapage du " + day(e.date()) + " est confirmée.", "MakeUpRequest",
                        e.makeUpRequestId())));
    }

    @TransactionalEventListener
    void on(GradesPublished e) {
        toClass(e.establishmentId(), e.schoolClassId(), NotificationType.GRADE, "Nouvelles notes",
                "Des notes viennent d'être publiées.", "GradeGrid", e.gradeGridId());
    }

    @TransactionalEventListener
    void on(ReportCardsPublished e) {
        toStudents(e.establishmentId(), e.studentIds(), NotificationType.GRADE, "Bulletin disponible",
                "Votre bulletin est disponible.", "ReportCard", null);
    }

    @TransactionalEventListener
    void on(ExamCalendarPublished e) {
        List<UUID> studentIds = new ArrayList<>();
        TenantContext.runAs(e.establishmentId(), () -> e.schoolClassIds()
                .forEach(classId -> studentIds.addAll(students.studentIdsInClass(classId))));
        toStudents(e.establishmentId(), studentIds, NotificationType.OTHER, "Calendrier des examens",
                "Le calendrier « " + e.name() + " » est publié.", "ExamSession", e.examSessionId());
        TenantContext.runAs(e.establishmentId(), () -> notifyInNewTransaction(PersonType.TEACHER,
                e.invigilatorTeacherIds(), NotificationType.INVIGILATION, "Surveillances",
                "Vos surveillances de la session « " + e.name() + " » sont publiées.", "ExamSession",
                e.examSessionId()));
    }

    /** The internship statuses as the student reads them. */
    private static final Map<String, String> INTERNSHIP_STATUS = Map.of(
            "PENDING_APPROVAL", "en attente de validation", "APPROVED", "approuvé", "REFUSED", "refusé",
            "AUTHORIZED_BY_SUPERVISOR", "autorisé par votre encadrant", "DEFENSE_REQUESTED", "soutenance demandée",
            "AUTHORIZED_TO_DEFEND", "autorisé à soutenir", "DEFENDED", "soutenu", "VALIDATED", "validé");

    @TransactionalEventListener
    void on(InternshipStatusChanged e) {
        toStudents(e.establishmentId(), List.of(e.studentId()), NotificationType.INTERNSHIP, "Stage",
                "Votre stage est maintenant " + INTERNSHIP_STATUS.getOrDefault(e.status(), e.status()) + ".",
                "Internship", e.internshipId());
    }

    /** The internship office handed internship requests to a permanent teacher: they approve or refuse them. */
    @TransactionalEventListener
    void on(InternshipsAssigned e) {
        String body = e.count() > 1
                ? e.count() + " demandes de stage vous sont confiées : validez-les ou refusez-les."
                : "Une demande de stage vous est confiée : validez-la ou refusez-la.";
        TenantContext.runAs(e.establishmentId(), () -> notifyInNewTransaction(PersonType.TEACHER,
                List.of(e.teacherId()), NotificationType.INTERNSHIP, "Demandes de stage", body, "Internship", null,
                "/stages"));
    }

    /** A PFE student asks their academic supervisor for the authorization to defend. */
    @TransactionalEventListener
    void on(InternshipAuthorizationRequested e) {
        TenantContext.runAs(e.establishmentId(), () -> notifyInNewTransaction(PersonType.TEACHER,
                List.of(e.teacherId()), NotificationType.INTERNSHIP, "Autorisation de soutenance",
                "Un étudiant que vous encadrez demande l'autorisation de soutenir son PFE.", "Internship",
                e.internshipId(), "/stages"));
    }

    /** The teacher is asked to check his new fee sheet in "Mes honoraires". */
    @TransactionalEventListener
    void on(TeacherFeesReady e) {
        String what = e.periodName() == null ? "Votre fiche d'honoraires" : "Vos honoraires du " + e.periodName();
        TenantContext.runAs(e.establishmentId(), () -> notifyInNewTransaction(PersonType.TEACHER,
                List.of(e.teacherId()), NotificationType.REQUEST, "Honoraires calculés",
                what + " (" + e.totalAmount() + " TND) sont calculés à partir de vos mois approuvés.",
                "TeacherPayment", e.paymentId(), "/honoraires"));
    }

    /** What the direction did with the teacher's month: he is told, and the notification opens that month. */
    @TransactionalEventListener
    void on(TeacherStatementChanged e) {
        String month = monthName(e.year(), e.month());
        String title;
        String body;
        switch (e.status()) {
            case "APPROVED" -> {
                title = "État de réalisation approuvé";
                body = "Votre état de réalisation de " + month + " est approuvé : il sera payé avec le semestre.";
            }
            case "DISAPPROVED" -> {
                title = "Approbation retirée";
                body = "La direction a retiré son approbation de " + month + " : il n'est plus payé pour l'instant.";
            }
            case "REMINDER" -> {
                title = "État de réalisation à approuver";
                body = "Votre état de réalisation de " + month + " attend votre approbation : vérifiez-le et approuvez-le.";
            }
            case "VALIDATED_FOR_YOU" -> {
                title = "Mois validé pour vous";
                body = "La direction a validé " + month + " à votre place. Vous pouvez le consulter.";
            }
            case "WITHDRAWN_FOR_YOU" -> {
                title = "Validation retirée";
                body = "La direction a retiré la validation de " + month + " : vérifiez-le et validez-le.";
            }
            default -> {
                title = "État de réalisation à revoir";
                body = "Votre état de réalisation de " + month + " a été corrigé : vérifiez-le et approuvez-le.";
            }
        }
        TenantContext.runAs(e.establishmentId(), () -> notifyInNewTransaction(PersonType.TEACHER,
                List.of(e.teacherId()), NotificationType.REQUEST, title, body,
                "TeacherStatement", e.statementId(), "/etats?mois=" + monthKey(e.year(), e.month())));
    }

    /**
     * A teacher validated his month, took his validation back, or claimed: the staff who handle teacher fees are
     * told, and the notification opens the month in the back office.
     */
    @TransactionalEventListener
    void on(TeacherStatementAnswered e) {
        String month = monthName(e.year(), e.month());
        String title;
        String body;
        switch (e.answer()) {
            case "VALIDATED" -> {
                title = "État de réalisation validé";
                body = e.teacherName() + " a validé " + month + " : il attend l'approbation de la direction.";
            }
            case "WITHDRAWN" -> {
                title = "Validation retirée par l'enseignant";
                body = e.teacherName() + " a retiré sa validation de " + month + ".";
            }
            default -> {
                title = "Réclamation sur un état de réalisation";
                String what = e.claims() == 0 ? "un problème sur le mois"
                        : e.claims() + (e.claims() > 1 ? " lignes" : " ligne");
                body = e.teacherName() + " signale " + what + " en " + month
                        + " : corrigez, puis renvoyez-lui le mois.";
            }
        }
        String link = "/honoraires/etats/" + e.teacherId() + "/" + monthKey(e.year(), e.month());
        TenantContext.runAs(e.establishmentId(), () -> notifications.notifyUsersAfterCommit(
                accounts.staffAllowedTo("TeacherPayment", Operation.WRITE), NotificationType.REQUEST, title, body,
                "TeacherStatementAnswer", e.statementId(), link));
    }

    private static String monthName(int year, int month) {
        return java.time.Month.of(month).getDisplayName(java.time.format.TextStyle.FULL, java.util.Locale.FRENCH)
                + " " + year;
    }

    private static String monthKey(int year, int month) {
        return year + "-" + (month < 10 ? "0" : "") + month;
    }

    @TransactionalEventListener
    void on(PaymentReceived e) {
        toStudents(e.establishmentId(), List.of(e.studentId()), NotificationType.OTHER, "Paiement reçu",
                "Paiement de " + e.amount() + " TND reçu (reçu " + e.receiptNumber() + ").", "Payment", e.paymentId());
    }

    @TransactionalEventListener
    void on(PaymentReminderSent e) {
        String message = e.message() == null || e.message().isBlank()
                ? "Échéance du " + e.dueDate() + " : " + e.amountDue() + " TND restent à payer." : e.message();
        toStudents(e.establishmentId(), List.of(e.studentId()), NotificationType.REQUEST, "Rappel de paiement",
                message, "Installment", e.installmentId());
    }

    private void toStudents(UUID establishmentId, List<UUID> studentIds, NotificationType type, String title,
            String body, String targetType, UUID targetId) {
        if (studentIds.isEmpty()) {
            return;
        }
        TenantContext.runAs(establishmentId, () -> notifyInNewTransaction(PersonType.STUDENT, studentIds, type, title,
                body, targetType, targetId));
    }

    private void toClass(UUID establishmentId, UUID schoolClassId, NotificationType type, String title, String body,
            String targetType, UUID targetId) {
        List<UUID> studentIds = TenantContext.callAs(establishmentId, () -> students.studentIdsInClass(schoolClassId));
        toStudents(establishmentId, studentIds, type, title, body, targetType, targetId);
    }

    private void notifyInNewTransaction(PersonType type, List<UUID> personIds, NotificationType notificationType,
            String title, String body, String targetType, UUID targetId) {
        notifications.notifyPeopleAfterCommit(type, personIds, notificationType, title, body, targetType, targetId);
    }

    private void notifyInNewTransaction(PersonType type, List<UUID> personIds, NotificationType notificationType,
            String title, String body, String targetType, UUID targetId, String link) {
        notifications.notifyPeopleAfterCommit(type, personIds, notificationType, title, body, targetType, targetId,
                link);
    }

    private String subjectName(UUID establishmentId, UUID assignmentId) {
        return TenantContext.callAs(establishmentId, () -> teaching.findAssignment(assignmentId)
                .map(TeachingAssignmentInfo::subjectName).orElse("cours"));
    }

    private static String documentStatus(String status) {
        return switch (status) {
            case "IN_PROGRESS" -> "en traitement";
            case "DONE" -> "traitée";
            case "REJECTED" -> "rejetée";
            default -> "déposée";
        };
    }

    private static final java.time.format.DateTimeFormatter DAY =
            java.time.format.DateTimeFormatter.ofPattern("EEEE d MMMM yyyy", java.util.Locale.FRENCH);

    /** "lundi 16 novembre 2026": notifications are read by people, not machines. */
    static String day(java.time.LocalDate date) {
        return date == null ? "" : DAY.format(date);
    }

    /** "08:30" from a time. */
    static String hour(java.time.LocalTime time) {
        return time == null ? "" : time.toString().substring(0, 5);
    }
}
