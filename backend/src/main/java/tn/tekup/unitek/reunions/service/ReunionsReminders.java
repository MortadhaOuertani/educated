package tn.tekup.unitek.reunions.service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tn.tekup.unitek.reunions.domain.ActionStatus;
import tn.tekup.unitek.reunions.domain.Meeting;
import tn.tekup.unitek.reunions.domain.MeetingActionRepository;
import tn.tekup.unitek.reunions.domain.MeetingParticipant;
import tn.tekup.unitek.reunions.domain.MeetingRepository;
import tn.tekup.unitek.reunions.domain.MeetingStatus;
import tn.tekup.unitek.reunions.domain.ParticipantResponse;
import tn.tekup.unitek.shared.security.EstablishmentDirectory;
import tn.tekup.unitek.shared.tenant.TenantContext;

/**
 * The automatic reminders, every quarter of an hour in each establishment: the participants of a meeting starting
 * within 24 hours (once per meeting, again after it is moved), and the owners of overdue actions (every three days).
 */
@Component
public class ReunionsReminders {

    private static final Logger log = LoggerFactory.getLogger(ReunionsReminders.class);

    public record Sent(int meetings, int actions) {
    }

    private final EstablishmentDirectory establishments;
    private final MeetingRepository meetings;
    private final MeetingActionRepository actions;
    private final MeetingService meetingService;
    private final ActionService actionService;
    private final TransactionTemplate tx;
    private final boolean enabled;

    ReunionsReminders(EstablishmentDirectory establishments, MeetingRepository meetings,
            MeetingActionRepository actions, MeetingService meetingService, ActionService actionService,
            PlatformTransactionManager transactionManager,
            @Value("${unitek.reunions.reminders-enabled:true}") boolean enabled) {
        this.establishments = establishments;
        this.meetings = meetings;
        this.actions = actions;
        this.meetingService = meetingService;
        this.actionService = actionService;
        this.tx = new TransactionTemplate(transactionManager);
        this.enabled = enabled;
    }

    @Scheduled(initialDelayString = "PT2M", fixedDelayString = "PT15M")
    void everyQuarter() {
        if (!enabled) {
            return;
        }
        for (var establishmentId : establishments.allEstablishmentIds()) {
            try {
                TenantContext.runAs(establishmentId, this::sendDue);
            } catch (RuntimeException e) {
                log.warn("Meeting reminders failed for establishment {}: {}", establishmentId, e.getMessage());
            }
        }
    }

    /** Sends the reminders that are due in the current establishment. */
    public Sent sendDue() {
        return tx.execute(status -> {
            LocalDateTime now = LocalDateTime.now(Ics.ZONE);
            LocalDate today = now.toLocalDate();
            int meetingsReminded = 0;
            for (Meeting m : meetings.findAllByMeetingDateBetween(today, today.plusDays(1))) {
                LocalDateTime start = LocalDateTime.of(m.getMeetingDate(), m.getStartsAt());
                if (m.getStatus() == MeetingStatus.CANCELLED || m.getRemindedAt() != null || start.isBefore(now)
                        || start.isAfter(now.plusHours(24))) {
                    continue;
                }
                List<MeetingParticipant> to = meetingService.participants(m.getId()).stream()
                        .filter(p -> p.getResponse() != ParticipantResponse.DECLINED
                                && p.getResponse() != ParticipantResponse.UNAVAILABLE).toList();
                meetingService.sendInvitation(List.of(m), to, "Rappel", null);
                m.setRemindedAt(Instant.now());
                meetingsReminded++;
            }
            int actionsReminded = 0;
            for (var a : actions.findAllByStatusNot(ActionStatus.DONE)) {
                if (actionService.remindIfOverdue(a, today)) {
                    actionsReminded++;
                }
            }
            return new Sent(meetingsReminded, actionsReminded);
        });
    }
}
