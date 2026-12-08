import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  AppModule,
  ApiService,
  PermissionPolicy,
  RoleDetail,
  RoleSummary,
  SessionService,
  errorMessage,
} from '@edu/core';
import {
  CHANGE_TYPE,
  ChangeRequest,
  LayersForm,
  MODULE_LABELS,
  POLICY_LABELS,
  STATE_LABELS,
  DENIABLE_ACTIONS,
  ENTITY_GROUPS,
  RIGHT_LABELS,
  Right,
  withRight,
  entitiesOf,
  RELATED_READS,
  isPlainRead,
  readRule,
  entityLabel,
  layersFormOf,
  navigationRulesOf,
  splitActions,
} from './roles.model';
import { sectionsOf } from '../../core/access';
import { RowAction, RowActionsComponent, ConfirmService, FilterBarComponent, FilterField, FilterValues, IconComponent, ModalComponent, applyFilters, optionsOf, EmptyStateComponent, toastSignal } from '@edu/ui';
import { map, switchMap } from 'rxjs';
import { RecordActions } from '../../shared/record-actions.service';
import { AdminHeadComponent } from '../../shared/admin-head.component';

const YES_NO = { true: 'Oui', false: 'Non' };

/**
 * Rôles: the roles in a filterable table; create one and edit its layers (visible modules, rights per entity,
 * denied actions) beside the list of roles. Sensitive changes (policy, administrative flag) are applied at once for a Super Admin,
 * otherwise they wait in "Demandes à approuver".
 */
@Component({
  selector: 'edu-roles-page',
  imports: [
    AdminHeadComponent,
    EmptyStateComponent,
    RowActionsComponent,
    DatePipe,
    FormsModule,
    IconComponent,
    ModalComponent,
    FilterBarComponent,
  ],
  templateUrl: './roles.page.html',
})
export class RolesPage {
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  private readonly confirm = inject(ConfirmService);
  protected readonly session = inject(SessionService);

  protected readonly policies = POLICY_LABELS;
  protected readonly policyKeys = Object.keys(POLICY_LABELS) as PermissionPolicy[];
  protected readonly moduleLabels = MODULE_LABELS;
  protected readonly moduleKeys = Object.keys(MODULE_LABELS) as AppModule[];
  protected readonly states = STATE_LABELS;
  protected readonly changeTypes = CHANGE_TYPE;
  protected readonly rightKeys = Object.keys(RIGHT_LABELS) as Right[];
  protected readonly rightLabels = RIGHT_LABELS;
  protected readonly deniableActions = DENIABLE_ACTIONS;
  protected readonly canEdit = this.session.can('Role', 'WRITE');

  protected readonly roles = signal<RoleSummary[]>([]);
  protected readonly filterFields: FilterField[] = [
    { key: 'name', label: 'Nom' },
    { key: 'description', label: 'Description' },
    { key: 'permissionPolicy', label: 'Politique', type: 'select', options: optionsOf(POLICY_LABELS) },
    { key: 'administrative', label: 'Administratif', type: 'select', options: optionsOf(YES_NO) },
    { key: 'systemRole', label: 'Rôle système', type: 'select', options: optionsOf(YES_NO) },
  ];
  protected readonly filters = signal<FilterValues>({});
  protected readonly shown = computed(() =>
    applyFilters(this.roles(), this.filterFields, this.filters(), (r, key) => r[key as keyof RoleSummary]),
  );
  /** Cards or a table for the list. */
  protected readonly view = signal<'cards' | 'table'>('cards');
  protected readonly creating = signal(false);
  protected readonly editing = signal(false);
  protected readonly detail = signal<RoleDetail | null>(null);
  protected readonly canDelete = this.session.can('Role', 'DELETE');
  /** The roles beside the editor, narrowed by name. */
  protected readonly roleQuery = signal('');
  protected readonly listedRoles = computed(() =>
    this.roles().filter((r) => r.name.toLowerCase().includes(this.roleQuery().trim().toLowerCase())),
  );
  protected editName = '';
  protected readonly requests = signal<ChangeRequest[]>([]);
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');

  protected form: LayersForm | null = null;
  protected newRole = { name: '', description: '', permissionPolicy: 'DENY_ALL_BY_DEFAULT' as PermissionPolicy };
  protected requestedPolicy: PermissionPolicy = 'DENY_ALL_BY_DEFAULT';

  constructor() {
    this.loadRoles();
    this.loadRequests();
  }

  protected open(role: RoleSummary): void {
    this.notice.set(null);
    this.api.get<RoleDetail>(`/administration/roles/${role.id}`).subscribe({
      next: (detail) => {
        this.detail.set(detail);
        this.form = layersFormOf(detail);
        this.editName = detail.role.name;
        this.requestedPolicy = detail.role.permissionPolicy;
        this.editing.set(true);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected startCreate(): void {
    this.newRole = { name: '', description: '', permissionPolicy: 'DENY_ALL_BY_DEFAULT' };
    this.creating.set(true);
  }

  protected createRole(): void {
    this.api.post<RoleSummary>('/administration/roles', this.newRole).subscribe({
      next: (created) => {
        this.creating.set(false);
        this.done('Rôle créé : choisissez ses modules et ses droits.');
        this.loadRoles();
        this.open(created);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  /**
   * Checking a module shows it to the role's users and gives them read access to its objects (adjust each right
   * below); unchecking it hides it and takes its object rights away.
   */
  protected toggleModule(module: AppModule, checked: boolean): void {
    const form = this.form;
    if (!form) {
      return;
    }
    const others = form.visibleModules.filter((m) => m !== module);
    form.visibleModules = checked ? [...others, module] : others;
    const objects = entitiesOf(module);
    const related = RELATED_READS[module] ?? [];
    if (checked) {
      const wanted = [...objects, ...related];
      const missing = wanted.filter(
        (code, i) => wanted.indexOf(code) === i && !form.typePermissions.some((r) => r.targetType === code),
      );
      form.typePermissions = [...form.typePermissions, ...missing.map(readRule)];
    } else {
      // Its own objects go; a read it brought from another module goes too, unless a checked module still needs it.
      const stillNeeded = new Set(form.visibleModules.flatMap((m) => [...entitiesOf(m), ...(RELATED_READS[m] ?? [])]));
      form.typePermissions = form.typePermissions.filter(
        (r) =>
          !objects.includes(r.targetType) &&
          !(related.includes(r.targetType) && !stillNeeded.has(r.targetType) && isPlainRead(r)),
      );
    }
  }

  /** The objects of a module, with the name staff know them by. */
  protected objectsOf(module: AppModule): { code: string; label: string }[] {
    return ENTITY_GROUPS.filter((g) => g.appModule === module).flatMap((g) => g.entities);
  }

  protected stateOf(form: LayersForm, code: string, right: Right): string {
    return form.typePermissions.find((r) => r.targetType === code)?.[right] ?? 'INHERIT';
  }

  /** Hérité, then Autorisé, then Refusé, then Hérité again. */
  protected cycleRight(form: LayersForm, code: string, right: Right): void {
    const next: Record<string, string> = { INHERIT: 'ALLOW', ALLOW: 'DENY', DENY: 'INHERIT' };
    form.typePermissions = withRight(form.typePermissions, code, right, next[this.stateOf(form, code, right)]);
  }

  /** Every object of the module at once: all rights, reading only, or the default policy. */
  protected setModule(module: AppModule, preset: 'all' | 'read' | 'none'): void {
    const form = this.form;
    if (!form) {
      return;
    }
    for (const { code } of this.objectsOf(module)) {
      for (const right of this.rightKeys) {
        const state = preset === 'all' || (preset === 'read' && right === 'read') ? 'ALLOW' : 'INHERIT';
        form.typePermissions = withRight(form.typePermissions, code, right, state);
      }
    }
  }

  /** The sections of a module in the menu, each with the object it lists (its « Voir » right must be allowed). */
  protected sectionsOf(module: AppModule): { label: string; link: string; group: string; object: string }[] {
    return sectionsOf(module).map((s) => ({ ...s, object: entityLabel(s.entityType) }));
  }

  protected isSectionShown(form: LayersForm, link: string): boolean {
    return !form.hiddenSections.includes(link);
  }

  protected toggleSection(form: LayersForm, link: string, shown: boolean): void {
    const others = form.hiddenSections.filter((l) => l !== link);
    form.hiddenSections = shown ? others : [...others, link];
  }

  protected isDenied(form: LayersForm, action: string): boolean {
    return splitActions(form.deniedActions).includes(action);
  }

  protected toggleDenied(form: LayersForm, action: string, denied: boolean): void {
    const others = splitActions(form.deniedActions).filter((a) => a !== action);
    form.deniedActions = (denied ? [...others, action] : others).join(', ');
  }

  protected saveLayers(detail: RoleDetail): void {
    if (!this.form) {
      return;
    }
    const name = this.editName.trim();
    if (name !== detail.role.name) {
      this.api
        .put(`/administration/roles/${detail.role.id}`, { name, description: this.form.description })
        .subscribe({ next: () => this.putLayers(detail), error: (e) => this.error.set(errorMessage(e)) });
    } else {
      this.putLayers(detail);
    }
  }

  private putLayers(detail: RoleDetail): void {
    if (!this.form) {
      return;
    }
    const body = {
      description: this.form.description,
      visibleModules: this.form.visibleModules,
      typePermissions: this.form.typePermissions,
      navigationPermissions: navigationRulesOf(this.form),
      deniedActions: splitActions(this.form.deniedActions),
    };
    this.api.put<RoleDetail>(`/administration/roles/${detail.role.id}/layers`, body).subscribe({
      next: (saved) => {
        this.detail.set(saved);
        this.form = layersFormOf(saved);
        this.editing.set(false);
        this.loadRoles();
        this.done('Rôle enregistré. Les droits changent à la prochaine connexion des utilisateurs.');
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected async removeRole(role: RoleSummary): Promise<void> {
    const sure = await this.confirm.ask({
      title: 'Supprimer le rôle',
      message: `Le rôle « ${role.name} » sera supprimé.`,
      confirmLabel: 'Supprimer le rôle',
      danger: true,
    });
    if (!sure) {
      return;
    }
    this.api.delete(`/administration/roles/${role.id}`).subscribe({
      next: () => {
        this.editing.set(false);
        this.loadRoles();
        this.act.say('Rôle supprimé.');
      },
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  protected requestPolicy(detail: RoleDetail): void {
    const body = { changeType: 'CHANGE_POLICY', permissionPolicy: this.requestedPolicy };
    this.api.post<ChangeRequest>(`/administration/roles/${detail.role.id}/change-requests`, body).subscribe({
      next: (request) => {
        this.done(
          request.status === 'PENDING'
            ? 'Demande enregistrée : un Super Admin doit l’approuver.'
            : 'Changement appliqué.',
        );
        this.loadRequests();
        this.loadRoles();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private done(message: string): void {
    this.error.set(null);
    this.notice.set(message);
  }

  private loadRoles(): void {
    this.api.get<RoleSummary[]>('/administration/roles').subscribe({
      next: (roles) => this.roles.set(roles),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadRequests(): void {
    if (!this.session.can('RoleChangeRequest', 'READ')) {
      return;
    }
    this.api.get<ChangeRequest[]>('/administration/role-change-requests').subscribe({
      next: (list) => this.requests.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected requestActions(r: ChangeRequest): (RowAction | null)[] {
    const ref = { type: 'RoleChangeRequest', id: r.id, what: `la demande sur ${r.roleName}` };
    const decide = (answer: string) => () =>
      this.api.post(`/administration/role-change-requests/${r.id}/${answer}`, {});
    const done = () => {
      this.loadRequests();
      this.loadRoles();
    };
    return [
      this.act.call(ref, 'approve', decide('approve'), done, { label: 'Approuver' }),
      this.act.call(ref, 'refuse', decide('reject'), done, { label: 'Refuser', confirm: `Refuser ${ref.what} ?` }),
    ];
  }

  protected roleActions(role: RoleSummary): (RowAction | null)[] {
    const used = (role.members ?? 0) > 0 ? 'des comptes ont ce rôle' : null;
    return [
      { kind: this.canEdit && !role.administrative ? 'edit' : 'view', run: () => this.open(role) },
      this.session.can('Role', 'CREATE') && !role.administrative
        ? { kind: 'duplicate', run: () => this.duplicate(role) }
        : null,
      this.canDelete
        ? { kind: 'delete', run: () => void this.removeRole(role), off: role.systemRole ? 'rôle système' : used }
        : null,
    ];
  }

  /** A new role with the same modules and rights, opened to be renamed. */
  private duplicate(role: RoleSummary): void {
    const fresh = {
      name: `${role.name} (copie)`,
      description: role.description,
      permissionPolicy: 'DENY_ALL_BY_DEFAULT',
    };
    this.api
      .get<RoleDetail>(`/administration/roles/${role.id}`)
      .pipe(
        switchMap((from) =>
          this.api.post<RoleSummary>('/administration/roles', fresh).pipe(
            switchMap((created) =>
              this.api
                .put(`/administration/roles/${created.id}/layers`, {
                  description: role.description ?? '',
                  visibleModules: from.visibleModules,
                  typePermissions: from.typePermissions,
                  navigationPermissions: from.navigationPermissions,
                  deniedActions: from.deniedActions,
                })
                .pipe(map(() => created)),
            ),
          ),
        ),
      )
      .subscribe({
        next: (created) => {
          this.loadRoles();
          this.open(created);
        },
        error: (e) => this.act.say(errorMessage(e), true),
      });
  }
}
