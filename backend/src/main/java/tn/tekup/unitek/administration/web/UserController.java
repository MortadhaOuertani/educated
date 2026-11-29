package tn.tekup.unitek.administration.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.administration.domain.Role;
import tn.tekup.unitek.administration.domain.ApprovalStatus;
import tn.tekup.unitek.administration.domain.RoleChangeRequest;
import tn.tekup.unitek.administration.service.RoleAdministration;
import tn.tekup.unitek.administration.service.RoleAssignments;
import tn.tekup.unitek.administration.web.AdministrationDtos.ActiveRequest;
import tn.tekup.unitek.administration.web.AdministrationDtos.AssignRoleRequest;
import tn.tekup.unitek.administration.web.AdministrationDtos.ChangeRequestDto;
import tn.tekup.unitek.administration.web.AdministrationDtos.CreatedUserDto;
import tn.tekup.unitek.administration.web.AdministrationDtos.NewUserRequest;
import tn.tekup.unitek.administration.web.AdministrationDtos.RoleSummaryDto;
import tn.tekup.unitek.administration.web.AdministrationDtos.UserDetailDto;
import tn.tekup.unitek.administration.web.AdministrationDtos.UserDto;
import java.util.List;
import java.util.Map;
import tn.tekup.unitek.administration.domain.UserAccountRepository;
import tn.tekup.unitek.shared.web.ListQuery;
import tn.tekup.unitek.shared.web.PageResponse;

@Tag(name = "Administration - Users",
        description = "User accounts: create (with their Keycloak sign-in), activate, deactivate, assign and remove roles")
@RestController
@RequestMapping("/api/administration/users")
class UserController {

    record UpdateUserRequest(@NotBlank @Email String email, String firstName, String lastName) {
    }

    record ResetPasswordDto(String temporaryPassword) {
    }

    private final RoleAdministration administration;
    private final RoleAssignments roleAssignments;

    private final UserAccountRepository accountRepository;

    private static final ListQuery.Shape USERS = new ListQuery.Shape(
            Map.of("recordNumber", "recordNumber", "username", "username", "email", "email", "phone", "phone",
                    "personType", "personType", "lastLoginAt", "lastLoginAt"),
            List.of("username", "email"), Sort.by("username"));

    UserController(RoleAdministration administration, RoleAssignments roleAssignments,
            UserAccountRepository accountRepository) {
        this.accountRepository = accountRepository;
        this.administration = administration;
        this.roleAssignments = roleAssignments;
    }

    @GetMapping
    @PreAuthorize("@perm.can('UserAccount', 'READ')")
    @Transactional(readOnly = true)
    Object users(@RequestParam Map<String, String> params) {
        Map<UUID, List<Role>> roles = roleAssignments.activeRolesByUser();
        return ListQuery.paged(params).answer(accountRepository, USERS,
                u -> UserDto.from(u, roles.getOrDefault(u.getId(), List.of())));
    }

    /** Creates the Keycloak sign-in and the account; the temporary password is only sent in this answer. */
    @PostMapping
    @PreAuthorize("@perm.can('UserAccount', 'CREATE')")
    @ResponseStatus(HttpStatus.CREATED)
    CreatedUserDto create(@Valid @RequestBody NewUserRequest request) {
        var created = administration.createUser(request.username().trim(), request.email().trim(),
                request.firstName().trim(), request.lastName().trim(), request.personType(), request.personId(),
                request.roleId());
        var pending = created.pendingRole() == null || created.pendingRole().getStatus() != ApprovalStatus.PENDING
                ? null : ChangeRequestDto.from(created.pendingRole());
        return new CreatedUserDto(UserDto.from(created.account()), created.temporaryPassword(), pending);
    }

    @PutMapping("/{id}")
    @PreAuthorize("@perm.can('UserAccount', 'WRITE')")
    UserDto update(@PathVariable UUID id, @Valid @RequestBody UpdateUserRequest r) {
        return UserDto.from(administration.updateUser(id, r.email().trim(), r.firstName(), r.lastName()));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@perm.can('UserAccount', 'DELETE')")
    void delete(@PathVariable UUID id) {
        administration.deleteUser(id);
    }

    /** The temporary password is only sent in this answer. */
    @PostMapping("/{id}/reset-password")
    @PreAuthorize("@perm.can('UserAccount', 'WRITE')")
    ResetPasswordDto resetPassword(@PathVariable UUID id) {
        return new ResetPasswordDto(administration.resetPassword(id));
    }

    @GetMapping("/{id}")
    @PreAuthorize("@perm.can('UserAccount', 'READ')")
    @Transactional(readOnly = true)
    UserDetailDto user(@PathVariable UUID id) {
        return new UserDetailDto(UserDto.from(administration.user(id)),
                roleAssignments.activeRoles(id).stream().map(RoleSummaryDto::from).toList());
    }

    /** 200 when the role is given; 202 with a pending request when a non Super Admin asks for an admin role. */
    @PostMapping("/{id}/roles")
    @PreAuthorize("@perm.can('UserAccount', 'WRITE')")
    @Transactional
    ResponseEntity<ChangeRequestDto> assignRole(@PathVariable UUID id, @Valid @RequestBody AssignRoleRequest request) {
        RoleChangeRequest pending = administration.assignRole(id, request.roleId());
        if (pending == null || pending.getStatus() != ApprovalStatus.PENDING) {
            return ResponseEntity.ok().build();
        }
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(ChangeRequestDto.from(pending));
    }

    @DeleteMapping("/{id}/roles/{roleId}")
    @PreAuthorize("@perm.can('UserAccount', 'WRITE')")
    void removeRole(@PathVariable UUID id, @PathVariable UUID roleId) {
        administration.removeRole(id, roleId);
    }

    @PutMapping("/{id}/active")
    @PreAuthorize("@perm.can('UserAccount', 'WRITE')")
    UserDto setActive(@PathVariable UUID id, @RequestBody ActiveRequest request) {
        return UserDto.from(administration.setActive(id, request.active()));
    }
}
