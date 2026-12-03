package tn.tekup.unitek.administration.service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.administration.domain.UserAccount;
import tn.tekup.unitek.administration.domain.UserAccountRepository;
import tn.tekup.unitek.administration.domain.UserRoleRepository;
import tn.tekup.unitek.shared.audit.AuditLogger;
import tn.tekup.unitek.shared.mail.Mailer;
import tn.tekup.unitek.shared.security.EstablishmentDirectory;
import tn.tekup.unitek.shared.domain.PersonType;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.tenant.TenantContext;
import tn.tekup.unitek.shared.web.BusinessRuleException;

/**
 * Students' access to the platform: blocking or unblocking it, with the reason shown to them, and sending the
 * sign-in details again (a new temporary password, to be replaced at the next sign-in).
 */
@Service
@Transactional
public class StudentAccess {

    /** A student's access, for the badges and filters of the students' list. */
    public record AccessInfo(UUID studentId, UUID userId, String username, boolean active, String blockedReason,
            Instant blockedAt) {
    }

    /** What a block or unblock did: changed accounts, and students without any account. */
    public record AccessResult(int changed, List<UUID> withoutAccount) {
    }

    /** What a sending did: emails sent, and the students left out (no account, no email, blocked, failed). */
    public record SendResult(int sent, List<UUID> withoutAccount, List<UUID> withoutEmail, List<UUID> blocked,
            List<UUID> failed) {
    }

    private static final Logger log = LoggerFactory.getLogger(StudentAccess.class);

    private final UserAccountRepository accounts;
    private final UserRoleRepository userRoles;
    private final CurrentUserProvider currentUser;
    private final AuditLogger audit;
    private final RoleAdministration administration;
    private final Mailer mailer;
    private final EstablishmentDirectory establishments;
    private final String portalUrl;

    StudentAccess(UserAccountRepository accounts, UserRoleRepository userRoles, CurrentUserProvider currentUser,
            AuditLogger audit, RoleAdministration administration, Mailer mailer,
            EstablishmentDirectory establishments,
            @Value("${unitek.portal.student-url:http://localhost:4200}") String portalUrl) {
        this.accounts = accounts;
        this.userRoles = userRoles;
        this.currentUser = currentUser;
        this.audit = audit;
        this.administration = administration;
        this.mailer = mailer;
        this.establishments = establishments;
        this.portalUrl = portalUrl;
    }

    @Transactional(readOnly = true)
    public List<AccessInfo> studentAccess() {
        return accounts.findAllById(userRoles.findUserIdsByPersonType(PersonType.STUDENT)).stream()
                .filter(a -> a.getPersonId() != null)
                .map(a -> new AccessInfo(a.getPersonId(), a.getId(), a.getUsername(), a.isActive(),
                        a.getBlockedReason(), a.getBlockedAt()))
                .toList();
    }

    public AccessResult block(Collection<UUID> studentIds, String reason) {
        String why = reason == null ? "" : reason.trim();
        if (why.isEmpty()) {
            throw new BusinessRuleException("access.reason", "Give the reason of the block.");
        }
        if (why.length() > 500) {
            throw new BusinessRuleException("access.reason", "The reason is too long (500 characters at most).");
        }
        UUID by = currentUser.current().map(u -> u.userId()).orElse(null);
        return change(studentIds, account -> {
            account.setActive(false);
            account.setBlockedReason(why);
            account.setBlockedAt(Instant.now());
            account.setBlockedByUserId(by);
            audit.record("administration", "STUDENT_BLOCKED", "UserAccount", account.getId(), null);
        });
    }

    public AccessResult unblock(Collection<UUID> studentIds) {
        return change(studentIds, account -> {
            account.setActive(true);
            account.setBlockedReason(null);
            account.setBlockedAt(null);
            account.setBlockedByUserId(null);
            audit.record("administration", "STUDENT_UNBLOCKED", "UserAccount", account.getId(), null);
        });
    }

    /**
     * Emails each student their identifier and a new temporary password; the student chooses their own password at
     * the next sign-in. The old password stops working. One student's failure (Keycloak, mail) does not stop the rest:
     * no transaction here, each password reset commits on its own.
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public SendResult sendAccess(Collection<UUID> studentIds) {
        Set<UUID> ids = Set.copyOf(studentIds);
        List<UserAccount> found = accounts.findAllByPersonTypeAndPersonIdIn(PersonType.STUDENT, ids);
        Set<UUID> withAccount = found.stream().map(UserAccount::getPersonId).collect(Collectors.toSet());
        List<UUID> withoutAccount = ids.stream().filter(id -> !withAccount.contains(id)).toList();
        List<UUID> withoutEmail = new ArrayList<>();
        List<UUID> blocked = new ArrayList<>();
        List<UUID> failed = new ArrayList<>();
        String school = TenantContext.currentEstablishment().flatMap(establishments::nameOf).orElse("");
        int sent = 0;
        for (UserAccount account : found) {
            if (!account.isActive()) {
                blocked.add(account.getPersonId());
            } else if (account.getEmail() == null || account.getEmail().isBlank()) {
                withoutEmail.add(account.getPersonId());
            } else {
                try {
                    String password = administration.resetPassword(account.getId());
                    mailer.send(account.getEmail(), "Vos accès à l'espace étudiant " + school, """
                            Bonjour,

                            Voici vos accès à l'espace étudiant %s.

                            Adresse : %s
                            Identifiant : %s
                            Mot de passe provisoire : %s

                            À la connexion, vous choisirez un nouveau mot de passe. L'ancien ne fonctionne plus.

                            %s
                            """.formatted(school, portalUrl, account.getUsername(), password, school));
                    audit.record("administration", "STUDENT_ACCESS_SENT", "UserAccount", account.getId(), null);
                    sent++;
                } catch (RuntimeException e) {
                    log.warn("Access of {} not sent: {}", account.getUsername(), e.getMessage());
                    failed.add(account.getPersonId());
                }
            }
        }
        return new SendResult(sent, withoutAccount, withoutEmail, blocked, failed);
    }

    private AccessResult change(Collection<UUID> studentIds, java.util.function.Consumer<UserAccount> action) {
        Set<UUID> ids = Set.copyOf(studentIds);
        List<UserAccount> found = accounts.findAllByPersonTypeAndPersonIdIn(PersonType.STUDENT, ids);
        found.forEach(action);
        Set<UUID> withAccount = found.stream().map(UserAccount::getPersonId).collect(Collectors.toSet());
        List<UUID> without = new ArrayList<>(ids.stream().filter(id -> !withAccount.contains(id)).toList());
        return new AccessResult(found.size(), without);
    }

    /** Why the signed-in account is refused, for the "access suspended" page (null when it is not blocked). */
    @Transactional(readOnly = true)
    public String blockedReasonOf(UUID keycloakId, String username) {
        return accounts.findByKeycloakId(keycloakId).or(() -> accounts.findByUsernameIgnoreCase(username))
                .filter(a -> !a.isActive()).map(a -> a.getBlockedReason() == null ? "" : a.getBlockedReason())
                .orElse(null);
    }
}
