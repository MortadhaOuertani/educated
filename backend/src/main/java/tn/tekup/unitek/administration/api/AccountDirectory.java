package tn.tekup.unitek.administration.api;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.administration.domain.UserAccount;
import tn.tekup.unitek.administration.domain.UserAccountRepository;
import tn.tekup.unitek.administration.domain.UserRoleRepository;
import tn.tekup.unitek.administration.security.RoleRules;
import tn.tekup.unitek.administration.service.RoleAssignments;
import tn.tekup.unitek.shared.domain.PersonType;
import tn.tekup.unitek.shared.security.Operation;

/** Finds the accounts behind students, teachers and staff, so other modules can notify them. */
@Service
@Transactional(readOnly = true)
public class AccountDirectory {

    public record AccountInfo(UUID userId, String username, PersonType personType, UUID personId) {
    }

    private final UserAccountRepository accounts;
    private final UserRoleRepository userRoles;
    private final RoleAssignments roleAssignments;

    AccountDirectory(UserAccountRepository accounts, UserRoleRepository userRoles, RoleAssignments roleAssignments) {
        this.accounts = accounts;
        this.userRoles = userRoles;
        this.roleAssignments = roleAssignments;
    }

    /**
     * Staff accounts whose roles today allow this operation on this kind of record (a Super Admin's role allows
     * everything): who to tell when there is such work to handle.
     */
    public List<UUID> staffAllowedTo(String targetType, Operation operation) {
        return usersOfEstablishment(PersonType.STAFF).stream()
                .filter(id -> RoleRules.can(roleAssignments.activeRoles(id), targetType, operation)).toList();
    }

    /** Account ids of the given students or teachers (people without an account are skipped). */
    public List<UUID> userIdsOf(PersonType type, Collection<UUID> personIds) {
        if (personIds.isEmpty()) {
            return List.of();
        }
        return accounts.findAllByPersonTypeAndPersonIdIn(type, personIds).stream().map(UserAccount::getId).toList();
    }

    /** Everyone of that kind with a role in the current establishment. STAFF includes unlinked admin accounts. */
    public List<UUID> usersOfEstablishment(PersonType type) {
        return type == PersonType.STAFF ? userRoles.findStaffUserIds() : userRoles.findUserIdsByPersonType(type);
    }

    /** Accounts of the given students or teachers (people without an account are skipped). */
    public List<AccountInfo> accountsOf(PersonType type, Collection<UUID> personIds) {
        if (personIds.isEmpty()) {
            return List.of();
        }
        return accounts.findAllByPersonTypeAndPersonIdIn(type, personIds).stream()
                .map(a -> new AccountInfo(a.getId(), a.getUsername(), a.getPersonType(), a.getPersonId())).toList();
    }

    /** The staff of the current establishment by fonction: role name to the accounts that hold it today. */
    public java.util.Map<String, List<UUID>> staffByRole() {
        java.util.Set<UUID> staff = new java.util.HashSet<>(usersOfEstablishment(PersonType.STAFF));
        java.util.Map<String, List<UUID>> byRole = new java.util.TreeMap<>();
        roleAssignments.activeRolesByUser().forEach((userId, roles) -> {
            if (staff.contains(userId)) {
                roles.forEach(role -> byRole.computeIfAbsent(role.getName(), k -> new java.util.ArrayList<>())
                        .add(userId));
            }
        });
        return byRole;
    }

    /** The e-mail address of an account, when it has one. */
    public Optional<String> emailOf(UUID userId) {
        return accounts.findById(userId).map(UserAccount::getEmail).filter(e -> e != null && !e.isBlank());
    }

    public Optional<AccountInfo> findAccount(UUID userId) {
        return accounts.findById(userId)
                .map(a -> new AccountInfo(a.getId(), a.getUsername(), a.getPersonType(), a.getPersonId()));
    }
}
