package tn.tekup.unitek.administration.security;

import jakarta.persistence.EntityManager;
import jakarta.persistence.metamodel.EntityType;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.administration.domain.NavigationPermission;
import tn.tekup.unitek.administration.domain.PermissionState;
import tn.tekup.unitek.administration.domain.Role;
import tn.tekup.unitek.administration.service.RoleAssignments;
import tn.tekup.unitek.shared.domain.AppModule;
import tn.tekup.unitek.shared.security.CurrentUser;
import tn.tekup.unitek.shared.security.Operation;

/** Everything the front-ends need to show or hide menus and buttons for the current user. */
@Service
@Transactional(readOnly = true)
public class MyAccess {

    /** hiddenSections: the menu sections (their link, e.g. "/mentions") that every role of the user hides. */
    public record Summary(List<AppModule> visibleModules, Map<String, List<Operation>> permissions,
            List<String> deniedActions, List<String> hiddenSections) {
    }

    private final RoleAssignments roleAssignments;
    private final EntityManager entityManager;

    MyAccess(RoleAssignments roleAssignments, EntityManager entityManager) {
        this.roleAssignments = roleAssignments;
        this.entityManager = entityManager;
    }

    public Summary of(CurrentUser user) {
        List<Role> roles = roleAssignments.activeRoles(user.userId());
        List<AppModule> modules = Arrays.stream(AppModule.values())
                .filter(module -> user.administrative() || RoleRules.isModuleVisible(roles, module))
                .toList();
        Map<String, List<Operation>> permissions = new TreeMap<>();
        for (EntityType<?> entity : entityManager.getMetamodel().getEntities()) {
            List<Operation> allowed = Arrays.stream(Operation.values())
                    .filter(op -> user.administrative() || RoleRules.can(roles, entity.getName(), op))
                    .toList();
            if (!allowed.isEmpty()) {
                permissions.put(entity.getName(), allowed);
            }
        }
        List<String> denied = user.administrative() ? List.of() : roles.stream()
                .flatMap(role -> role.getDeniedActions().stream())
                .map(action -> action.getActionKey())
                .filter(key -> !RoleRules.canRunAction(roles, key))
                .distinct()
                .sorted()
                .toList();
        return new Summary(modules, permissions, denied, user.administrative() ? List.of() : hiddenSections(roles));
    }

    /** A section stays in the menu as soon as one of the user's roles does not hide it. */
    private static List<String> hiddenSections(List<Role> roles) {
        Set<String> hidden = null;
        for (Role role : roles) {
            Set<String> hiddenByRole = role.isAdministrative() ? Set.of() : role.getNavigationPermissions().stream()
                    .filter(n -> n.getCanNavigate() == PermissionState.DENY)
                    .map(NavigationPermission::getItemPath)
                    .collect(Collectors.toSet());
            if (hidden == null) {
                hidden = new TreeSet<>(hiddenByRole);
            } else {
                hidden.retainAll(hiddenByRole);
            }
        }
        return hidden == null ? List.of() : List.copyOf(hidden);
    }
}
