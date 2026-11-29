package tn.tekup.unitek.administration.service;

import java.time.Instant;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.BiConsumer;
import java.util.function.Function;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.administration.api.RoleChanged;
import tn.tekup.unitek.administration.domain.ApprovalStatus;
import tn.tekup.unitek.administration.domain.DeniedAction;
import tn.tekup.unitek.administration.domain.DisplayDensity;
import tn.tekup.unitek.administration.domain.NavigationPermission;
import tn.tekup.unitek.administration.domain.PermissionPolicy;
import tn.tekup.unitek.administration.domain.PermissionState;
import tn.tekup.unitek.administration.domain.Role;
import tn.tekup.unitek.administration.domain.RoleChangeRequest;
import tn.tekup.unitek.administration.domain.RoleChangeRequestRepository;
import tn.tekup.unitek.administration.domain.RoleChangeType;
import tn.tekup.unitek.administration.domain.RoleModuleAccess;
import tn.tekup.unitek.administration.domain.RolePreset;
import tn.tekup.unitek.administration.domain.RoleRepository;
import tn.tekup.unitek.administration.domain.UserRoleRepository;
import tn.tekup.unitek.administration.domain.ThemeMode;
import tn.tekup.unitek.administration.domain.TypePermission;
import tn.tekup.unitek.administration.domain.UserAccount;
import tn.tekup.unitek.administration.domain.UserAccountRepository;
import tn.tekup.unitek.shared.audit.AuditLogger;
import tn.tekup.unitek.shared.domain.AppModule;
import tn.tekup.unitek.shared.domain.PersonType;
import tn.tekup.unitek.shared.security.CurrentUser;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;
import tools.jackson.databind.json.JsonMapper;

/**
 * Role and user administration. Two safety rules from the survey findings:
 * nobody changes roles they hold themselves, and admin-level changes need a second Super Admin.
 */
@Service
@Transactional
public class RoleAdministration {

    public record TypeRule(String targetType, PermissionState read, PermissionState write, PermissionState create,
            PermissionState delete, PermissionState navigate) {
    }

    public record NavigationRule(String itemPath, PermissionState navigate) {
    }

    /** What a role change request asks for (stored as JSON in RoleChangeRequest.payloadJson). */
    /** A new account and the password to give the person for their first sign-in. */
    public record CreatedUser(UserAccount account, String temporaryPassword, RoleChangeRequest pendingRole) {
    }

    public record ChangePayload(UUID userAccountId, PermissionPolicy policy, Boolean administrative,
            Boolean canEditModel) {
    }

    private final RoleRepository roles;
    private final UserAccountRepository accounts;
    private final RoleChangeRequestRepository changeRequests;
    private final RoleAssignments roleAssignments;
    private final CurrentUserProvider currentUserProvider;
    private final AuditLogger audit;
    private final ApplicationEventPublisher events;
    private final JsonMapper json;
    private final KeycloakAccounts keycloak;
    private final UserRoleRepository userRoles;

    public RoleAdministration(RoleRepository roles, UserAccountRepository accounts,
            RoleChangeRequestRepository changeRequests, RoleAssignments roleAssignments,
            CurrentUserProvider currentUserProvider, AuditLogger audit, ApplicationEventPublisher events,
            JsonMapper json, KeycloakAccounts keycloak, UserRoleRepository userRoles) {
        this.userRoles = userRoles;
        this.keycloak = keycloak;
        this.roles = roles;
        this.accounts = accounts;
        this.changeRequests = changeRequests;
        this.roleAssignments = roleAssignments;
        this.currentUserProvider = currentUserProvider;
        this.audit = audit;
        this.events = events;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public List<Role> roles() {
        return roles.findAllByOrderByName();
    }

    @Transactional(readOnly = true)
    public Role role(UUID id) {
        return roles.findById(id).orElseThrow(() -> new NotFoundException("Role", id));
    }

    public Role createRole(String name, String description, PermissionPolicy policy) {
        if (roles.findByName(name).isPresent()) {
            throw new BusinessRuleException("role.duplicate", "A role named " + name + " already exists.");
        }
        Role role = new Role();
        role.setName(name);
        role.setDescription(description);
        role.setPreset(RolePreset.CUSTOM);
        role.setPermissionPolicy(policy == null ? PermissionPolicy.DENY_ALL_BY_DEFAULT : policy);
        if (role.getPermissionPolicy() == PermissionPolicy.ALLOW_ALL_BY_DEFAULT) {
            throw new BusinessRuleException("role.policy",
                    "New roles start from 'deny all' or 'read only'; 'allow all' needs an approved change.");
        }
        Role saved = roles.save(role);
        audit.record("administration", "ROLE_CREATED", "Role", saved.getId(), null);
        return saved;
    }

    /** Renames a role and changes its description; the built-in roles keep their names. */
    public Role renameRole(UUID roleId, String name, String description) {
        Role role = role(roleId);
        if (role.isSystemRole() && !role.getName().equals(name)) {
            throw new BusinessRuleException("role.system", "A built-in role cannot be renamed.");
        }
        if (roles.findByName(name).filter(other -> other != role).isPresent()) {
            throw new BusinessRuleException("role.duplicate", "A role named " + name + " already exists.");
        }
        role.setName(name);
        role.setDescription(description);
        audit.record("administration", "ROLE_RENAMED", "Role", roleId, null);
        return role;
    }

    /** Deletes a custom role nobody holds and with no change request on record. */
    public void deleteRole(UUID roleId) {
        Role role = role(roleId);
        if (role.isSystemRole()) {
            throw new BusinessRuleException("role.system", "A built-in role cannot be deleted.");
        }
        if (userRoles.existsByRole_Id(roleId) || changeRequests.existsByRole_Id(roleId)) {
            throw new BusinessRuleException("role.inUse", "This role is given to users or has change requests.");
        }
        // The name is freed for a new role.
        role.setName(role.getName() + " #" + role.getRecordNumber());
        role.archive();
        audit.record("administration", "ROLE_DELETED", "Role", roleId, null);
    }

    /** Replaces the module, type, navigation and denied-action layers of a role. */
    public Role updateLayers(UUID roleId, String description, List<AppModule> visibleModules, List<TypeRule> typeRules,
            List<NavigationRule> navigationRules, List<String> deniedActions) {
        Role role = editableRole(roleId);
        role.setDescription(description);

        // Rows kept from the last save are updated in place: removing them all and adding them back would insert the
        // new rows before deleting the old ones, and break the one-row-per-module (or object, path, action) rule.
        sync(role.getModuleAccess(), visibleModules, RoleModuleAccess::getModule, module -> module, module -> {
            RoleModuleAccess access = new RoleModuleAccess();
            access.setRole(role);
            access.setModule(module);
            return access;
        }, (access, module) -> access.setVisible(true));
        sync(role.getTypePermissions(), typeRules, TypePermission::getTargetType, TypeRule::targetType, rule -> {
            TypePermission permission = new TypePermission();
            permission.setRole(role);
            permission.setTargetType(rule.targetType());
            return permission;
        }, (permission, rule) -> {
            permission.setCanRead(orInherit(rule.read()));
            permission.setCanWrite(orInherit(rule.write()));
            permission.setCanCreate(orInherit(rule.create()));
            permission.setCanDelete(orInherit(rule.delete()));
            permission.setCanNavigate(orInherit(rule.navigate()));
        });
        sync(role.getNavigationPermissions(), navigationRules, NavigationPermission::getItemPath, NavigationRule::itemPath,
                rule -> {
                    NavigationPermission permission = new NavigationPermission();
                    permission.setRole(role);
                    permission.setItemPath(rule.itemPath());
                    return permission;
                }, (permission, rule) -> permission.setCanNavigate(orInherit(rule.navigate())));
        sync(role.getDeniedActions(), deniedActions, DeniedAction::getActionKey, actionKey -> actionKey, actionKey -> {
            DeniedAction denied = new DeniedAction();
            denied.setRole(role);
            denied.setActionKey(actionKey);
            return denied;
        }, (denied, actionKey) -> { });
        roles.flush();
        audit.record("administration", "ROLE_LAYERS_UPDATED", "Role", role.getId(), null);
        events.publishEvent(new RoleChanged(role.getEstablishmentId(), role.getId()));
        return role;
    }

    /** Changing the policy or the admin flags is a request until a Super Admin approves it; a Super Admin's own
     *  request is applied at once (an establishment usually has a single Super Admin). */
    public RoleChangeRequest requestChange(UUID roleId, RoleChangeType type, ChangePayload payload) {
        Role role = type == RoleChangeType.ASSIGN_ROLE ? role(roleId) : editableRole(roleId);
        String payloadJson = json.writeValueAsString(payload);
        RoleChangeRequest request = new RoleChangeRequest();
        request.setRole(role);
        request.setChangeType(type);
        request.setPayloadJson(payloadJson);
        request.setStatus(ApprovalStatus.PENDING);
        RoleChangeRequest saved = changeRequests.save(request);
        audit.record("administration", "ROLE_CHANGE_REQUESTED", "RoleChangeRequest", saved.getId(), payloadJson);
        return currentUserProvider.require().administrative() ? decide(saved.getId(), true) : saved;
    }

    @Transactional(readOnly = true)
    public List<RoleChangeRequest> pendingRequests() {
        return changeRequests.findAllByStatusOrderByCreatedAt(ApprovalStatus.PENDING);
    }

    public RoleChangeRequest decide(UUID requestId, boolean approve) {
        CurrentUser approver = currentUserProvider.require();
        RoleChangeRequest request = changeRequests.findById(requestId)
                .orElseThrow(() -> new NotFoundException("RoleChangeRequest", requestId));
        if (request.getStatus() != ApprovalStatus.PENDING) {
            throw new BusinessRuleException("roleChange.decided", "This request was already decided.");
        }
        if (!approver.administrative()) {
            throw new BusinessRuleException("roleChange.notAdmin", "Only a Super Admin can decide this request.");
        }
        if (approve) {
            apply(request);
        }
        request.setStatus(approve ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED);
        request.setDecidedByUserId(approver.userId());
        request.setDecidedAt(Instant.now());
        audit.record("administration", approve ? "ROLE_CHANGE_APPROVED" : "ROLE_CHANGE_REJECTED",
                "RoleChangeRequest", request.getId(), request.getPayloadJson());
        events.publishEvent(new RoleChanged(request.getEstablishmentId(), request.getRole().getId()));
        return request;
    }

    private void apply(RoleChangeRequest request) {
        ChangePayload payload = json.readValue(request.getPayloadJson(), ChangePayload.class);
        Role role = request.getRole();
        switch (request.getChangeType()) {
            case ASSIGN_ROLE -> roleAssignments.assign(user(payload.userAccountId()), role);
            case CHANGE_POLICY -> role.setPermissionPolicy(payload.policy());
            case GRANT_ADMINISTRATIVE -> role.setAdministrative(Boolean.TRUE.equals(payload.administrative()));
            case GRANT_CAN_EDIT_MODEL -> role.setCanEditModel(Boolean.TRUE.equals(payload.canEditModel()));
            default -> throw new BusinessRuleException("roleChange.unsupported",
                    "Unsupported change: " + request.getChangeType());
        }
    }

    @Transactional(readOnly = true)
    public Page<UserAccount> users(String search, Pageable pageable) {
        String text = search == null ? "" : search.trim();
        return accounts.findAllByUsernameContainingIgnoreCaseOrEmailContainingIgnoreCase(text, text, pageable);
    }

    @Transactional(readOnly = true)
    public UserAccount user(UUID id) {
        return accounts.findById(id).orElseThrow(() -> new NotFoundException("UserAccount", id));
    }

    /**
     * Creates a person's access: the sign-in account in Keycloak (temporary password, to change at the first
     * sign-in), the Unitek account linked to it and, when given, a first role (through {@link #assignRole}, so an
     * administrative role follows the usual approval).
     * shortcut: personId (the Teacher or Student behind a TEACHER/STUDENT account) is not checked against the other
     * modules, to keep administration free of them; check it through their directories if accounts come from imports.
     */
    @Transactional
    public CreatedUser createUser(String username, String email, String firstName, String lastName,
            PersonType personType, UUID personId, UUID roleId) {
        if (accounts.findByUsernameIgnoreCase(username).isPresent()) {
            throw new BusinessRuleException("user.exists", "This username is already used.");
        }
        if (personType != PersonType.STAFF && personId == null) {
            throw new BusinessRuleException("user.personMissing", "Choose the teacher or student this account is for.");
        }
        String password = KeycloakAccounts.temporaryPassword();
        UUID keycloakId = keycloak.create(username, email, firstName, lastName, password);
        UserAccount account = new UserAccount();
        account.setKeycloakId(keycloakId);
        account.setUsername(username);
        account.setEmail(email);
        account.setPersonType(personType);
        account.setPersonId(personType == PersonType.STAFF ? null : personId);
        account.setActive(true);
        account.setForcePasswordChange(true);
        account.setTheme(ThemeMode.SYSTEM);
        account.setDisplayDensity(DisplayDensity.NORMAL);
        account.setPreferredLocale("fr");
        account = accounts.save(account);
        audit.record("administration", "USER_CREATED", "UserAccount", account.getId(), null);
        RoleChangeRequest pending = roleId == null ? null : assignRole(account.getId(), roleId);
        return new CreatedUser(account, password, pending);
    }

    /** Gives a role. An administrative role becomes a request, applied at once when a Super Admin asks.
     *  Returns the request, or null when the role was given without one. */
    public RoleChangeRequest assignRole(UUID userId, UUID roleId) {
        rejectSelfChange(userId);
        Role role = role(roleId);
        if (role.isAdministrative() || role.isCanEditModel()) {
            return requestChange(roleId, RoleChangeType.ASSIGN_ROLE, new ChangePayload(userId, null, null, null));
        }
        roleAssignments.assign(user(userId), role);
        audit.record("administration", "ROLE_ASSIGNED", "UserAccount", userId, "{\"roleId\":\"" + roleId + "\"}");
        return null;
    }

    public void removeRole(UUID userId, UUID roleId) {
        rejectSelfChange(userId);
        roleAssignments.remove(userId, roleId);
        audit.record("administration", "ROLE_REMOVED", "UserAccount", userId, "{\"roleId\":\"" + roleId + "\"}");
    }

    /** The account is written first, so a refusal there leaves Keycloak as it was. */
    public UserAccount updateUser(UUID userId, String email, String firstName, String lastName) {
        UserAccount account = user(userId);
        requireSuperAdminFor(userId);
        account.setEmail(email);
        accounts.flush();
        keycloak.update(account.getKeycloakId(), email, firstName, lastName);
        audit.record("administration", "USER_UPDATED", "UserAccount", userId, null);
        return account;
    }

    /** Returns the temporary password, shown once. */
    public String resetPassword(UUID userId) {
        rejectSelfChange(userId);
        requireSuperAdminFor(userId);
        UserAccount account = user(userId);
        String password = KeycloakAccounts.temporaryPassword();
        keycloak.resetPassword(account.getKeycloakId(), password);
        account.setForcePasswordChange(true);
        audit.record("administration", "PASSWORD_RESET", "UserAccount", userId, null);
        return password;
    }

    /** The account, its roles and its sign-in are removed; what the person wrote or did stays. */
    public void deleteUser(UUID userId) {
        rejectSelfChange(userId);
        requireSuperAdminFor(userId);
        UserAccount account = user(userId);
        UUID keycloakId = account.getKeycloakId();
        account.delete();
        accounts.flush();
        roleAssignments.removeAll(userId);
        audit.record("administration", "USER_DELETED", "UserAccount", userId, null);
        if (keycloakId != null) {
            keycloak.delete(keycloakId);
        }
    }

    /** Taking over a Super Admin's e-mail or password would give their rights: only a Super Admin may. */
    private void requireSuperAdminFor(UUID userId) {
        if (roleAssignments.activeRoles(userId).stream().anyMatch(Role::isAdministrative)
                && !currentUserProvider.require().administrative()) {
            throw new BusinessRuleException("user.protected", "Only a Super Admin can change this account.");
        }
    }

    public UserAccount setActive(UUID userId, boolean active) {
        rejectSelfChange(userId);
        UserAccount account = user(userId);
        account.setActive(active);
        audit.record("administration", active ? "USER_ACTIVATED" : "USER_DEACTIVATED", "UserAccount", userId, null);
        return account;
    }

    private void rejectSelfChange(UUID userId) {
        if (currentUserProvider.require().userId().equals(userId)) {
            throw new BusinessRuleException("user.selfChange", "You cannot change your own access.");
        }
    }

    /** A user who is not a Super Admin may not edit a role they hold. Super Admin is never edited directly. */
    private Role editableRole(UUID roleId) {
        Role role = role(roleId);
        CurrentUser user = currentUserProvider.require();
        if (role.isAdministrative()) {
            throw new BusinessRuleException("role.protected", "The Super Admin role cannot be edited.");
        }
        boolean holdsIt = roleAssignments.activeRoles(user.userId()).stream().anyMatch(r -> r.getId().equals(roleId));
        if (holdsIt && !user.administrative()) {
            throw new BusinessRuleException("role.selfEdit", "You cannot edit a role you hold.");
        }
        return role;
    }

    private static PermissionState orInherit(PermissionState state) {
        return state == null ? PermissionState.INHERIT : state;
    }

    /**
     * Makes a role's rows match the wanted items, one row per key: rows whose key is gone are removed, the others are
     * updated, and missing ones are created. Duplicate keys in the wanted items keep the last one.
     */
    private static <R, W, K> void sync(List<R> rows, List<W> wanted, Function<R, K> rowKey, Function<W, K> wantedKey,
            Function<W, R> create, BiConsumer<R, W> update) {
        Map<K, W> byKey = new LinkedHashMap<>();
        wanted.forEach(item -> byKey.put(wantedKey.apply(item), item));
        rows.removeIf(row -> !byKey.containsKey(rowKey.apply(row)));
        Map<K, R> existing = new HashMap<>();
        rows.forEach(row -> existing.put(rowKey.apply(row), row));
        byKey.forEach((key, item) -> {
            R row = existing.get(key);
            if (row == null) {
                row = create.apply(item);
                rows.add(row);
            }
            update.accept(row, item);
        });
    }
}
