package tn.tekup.unitek.administration.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Sort;
import tn.tekup.unitek.shared.web.ListQuery;
import tn.tekup.unitek.administration.domain.Role;
import tn.tekup.unitek.administration.domain.RoleChangeRequestRepository;
import tn.tekup.unitek.administration.domain.RoleRepository;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.administration.service.RoleAdministration;
import tn.tekup.unitek.administration.service.RoleAssignments;
import tn.tekup.unitek.administration.service.RoleAdministration.ChangePayload;
import tn.tekup.unitek.administration.service.RoleAdministration.NavigationRule;
import tn.tekup.unitek.administration.service.RoleAdministration.TypeRule;
import tn.tekup.unitek.administration.web.AdministrationDtos.ChangeRequestBody;
import tn.tekup.unitek.administration.web.AdministrationDtos.ChangeRequestDto;
import tn.tekup.unitek.administration.web.AdministrationDtos.NewRoleRequest;
import tn.tekup.unitek.administration.web.AdministrationDtos.RoleDetailDto;
import tn.tekup.unitek.administration.web.AdministrationDtos.RoleLayersRequest;
import tn.tekup.unitek.administration.web.AdministrationDtos.RoleSummaryDto;

/** The role editor: roles, their permission layers, and approval of sensitive changes. */
@Tag(name = "Administration - Roles & permissions", description = "Roles, their permission layers (modules, policy, entity rights, menus, denied actions) and admin role approvals")
@RestController
@RequestMapping("/api/administration")
class RoleController {

    private final RoleAdministration administration;

    private final RoleRepository roleRepository;
    private final RoleChangeRequestRepository requestRepository;

    private static final ListQuery.Shape ROLES = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "name", "name", "preset", "preset",
                    "permissionPolicy", "permissionPolicy"),
            List.of("name", "description"), Sort.by("name"));
    private static final ListQuery.Shape REQUESTS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "status", "status", "changeType", "changeType", "roleId", "role.id",
                    "role", "role.name", "createdAt", "createdAt"),
            List.of("role.name"), Sort.by("createdAt"));

    private final RoleAssignments roleAssignments;

    RoleController(RoleAdministration administration, RoleRepository roleRepository,
            RoleChangeRequestRepository requestRepository, RoleAssignments roleAssignments) {
        this.roleAssignments = roleAssignments;
        this.roleRepository = roleRepository;
        this.requestRepository = requestRepository;
        this.administration = administration;
    }

    @GetMapping("/roles")
    @PreAuthorize("@perm.can('Role', 'READ')")
    @Transactional(readOnly = true)
    Object roles(@RequestParam Map<String, String> params) {
        Map<UUID, Long> members = roleAssignments.activeRolesByUser().values().stream().flatMap(List::stream)
                .collect(Collectors.groupingBy(Role::getId, Collectors.counting()));
        return ListQuery.of(params).answer(roleRepository, ROLES,
                r -> RoleSummaryDto.from(r, members.getOrDefault(r.getId(), 0L)));
    }

    @GetMapping("/roles/{id}")
    @PreAuthorize("@perm.can('Role', 'READ')")
    @Transactional(readOnly = true)
    RoleDetailDto role(@PathVariable UUID id) {
        return RoleDetailDto.from(administration.role(id));
    }

    @PostMapping("/roles")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.can('Role', 'CREATE')")
    RoleSummaryDto createRole(@Valid @RequestBody NewRoleRequest request) {
        return RoleSummaryDto.from(
                administration.createRole(request.name(), request.description(), request.permissionPolicy()));
    }

    @PutMapping("/roles/{id}")
    @PreAuthorize("@perm.can('Role', 'WRITE')")
    @Transactional
    RoleSummaryDto renameRole(@PathVariable UUID id, @Valid @RequestBody NewRoleRequest request) {
        return RoleSummaryDto.from(administration.renameRole(id, request.name(), request.description()));
    }

    @DeleteMapping("/roles/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@perm.can('Role', 'DELETE')")
    @Transactional
    void deleteRole(@PathVariable UUID id) {
        administration.deleteRole(id);
    }

    @PutMapping("/roles/{id}/layers")
    @PreAuthorize("@perm.can('Role', 'WRITE')")
    @Transactional
    RoleDetailDto updateLayers(@PathVariable UUID id, @Valid @RequestBody RoleLayersRequest request) {
        List<TypeRule> types = request.typePermissions().stream()
                .map(t -> new TypeRule(t.targetType(), t.read(), t.write(), t.create(), t.delete(), t.navigate()))
                .toList();
        List<NavigationRule> navigation = request.navigationPermissions().stream()
                .map(n -> new NavigationRule(n.itemPath(), n.navigate()))
                .toList();
        return RoleDetailDto.from(administration.updateLayers(id, request.description(), request.visibleModules(),
                types, navigation, request.deniedActions()));
    }

    /** Policy and admin-flag changes: applied at once for a Super Admin, otherwise a request a Super Admin approves. */
    @PostMapping("/roles/{id}/change-requests")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @PreAuthorize("@perm.can('Role', 'WRITE')")
    @Transactional
    ChangeRequestDto requestChange(@PathVariable UUID id, @Valid @RequestBody ChangeRequestBody body) {
        ChangePayload payload = new ChangePayload(null, body.permissionPolicy(), body.administrative(),
                body.canEditModel());
        return ChangeRequestDto.from(administration.requestChange(id, body.changeType(), payload));
    }

    @GetMapping("/role-change-requests")
    @PreAuthorize("@perm.can('RoleChangeRequest', 'READ')")
    @Transactional(readOnly = true)
    Object pendingRequests(@RequestParam Map<String, String> params) {
        return ListQuery.of(params).with("status", "PENDING").answer(requestRepository, REQUESTS, ChangeRequestDto::from);
    }

    @PostMapping("/role-change-requests/{id}/approve")
    @PreAuthorize("@perm.can('RoleChangeRequest', 'WRITE')")
    @Transactional
    ChangeRequestDto approve(@PathVariable UUID id) {
        return ChangeRequestDto.from(administration.decide(id, true));
    }

    @PostMapping("/role-change-requests/{id}/reject")
    @PreAuthorize("@perm.can('RoleChangeRequest', 'WRITE')")
    @Transactional
    ChangeRequestDto reject(@PathVariable UUID id) {
        return ChangeRequestDto.from(administration.decide(id, false));
    }
}
