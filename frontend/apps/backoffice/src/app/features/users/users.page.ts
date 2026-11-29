import { DatePipe, UpperCasePipe } from '@angular/common';
import { HttpResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ApiService,
  PageResponse,
  PersonType,
  RoleSummary,
  SessionService,
  Student,
  UserAccount,
  errorMessage,
} from '@edu/core';
import {
  RowAction,
  RowActionsComponent,
  ComboboxComponent,
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  ModalComponent,
  applyFilters,
  optionsOf,
  ConfirmService,
  EmptyStateComponent,
} from '@edu/ui';
import { CreatedUser, PersonOption, UserDetail } from './users.model';
import { RecordActions } from '../../shared/record-actions.service';
import { AdminHeadComponent } from '../../shared/admin-head.component';

const PERSON_TYPES: Record<string, string> = {
  STAFF: 'Personnel',
  TEACHER: 'Enseignant',
  STUDENT: 'Apprenant',
  GUARDIAN: 'Responsable',
};

const EMPTY_USER = {
  username: '',
  email: '',
  firstName: '',
  lastName: '',
  personType: 'STAFF' as PersonType,
  personId: '',
  roleId: '',
};

/**
 * Users: the accounts in a filterable table; create one (its Keycloak sign-in with a temporary password, and a
 * first role), give or remove roles, deactivate or reactivate an account. Forms open in pop-ups.
 */
@Component({
  selector: 'edu-users-page',
  imports: [
    AdminHeadComponent,
    EmptyStateComponent,
    RowActionsComponent,
    ComboboxComponent,
    FormsModule,
    IconComponent,
    ModalComponent,
    FilterBarComponent,
    UpperCasePipe,
    DatePipe,
  ],
  templateUrl: './users.page.html',
})
export class UsersPage {
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  private readonly session = inject(SessionService);
  private readonly confirm = inject(ConfirmService);
  protected readonly personTypes = PERSON_TYPES;
  protected readonly canWrite = this.session.can('UserAccount', 'WRITE');
  protected readonly canCreate = this.session.can('UserAccount', 'CREATE');

  protected readonly filterFields: FilterField[] = [
    { key: 'username', label: 'Identifiant' },
    { key: 'email', label: 'E-mail' },
    { key: 'personType', label: 'Type', type: 'select', options: optionsOf(PERSON_TYPES) },
    {
      key: 'active',
      label: 'État',
      type: 'select',
      options: [
        { value: 'true', label: 'Actif' },
        { value: 'false', label: 'Désactivé' },
      ],
    },
    { key: 'roles', label: 'Rôle' },
    { key: 'lastLoginAt', label: 'Dernière connexion', type: 'date' },
  ];
  protected readonly filters = signal<FilterValues>({});

  /** Null until the first answer, so the table shows grey rows meanwhile. */
  protected readonly users = signal<UserAccount[] | null>(null);
  protected readonly shown = computed(() =>
    applyFilters(this.users() ?? [], this.filterFields, this.filters(), (u, key) =>
      key === 'roles' ? (u.roles ?? []).join(', ') : u[key as keyof UserAccount],
    ),
  );
  protected readonly roles = signal<RoleSummary[]>([]);
  protected readonly selected = signal<UserDetail | null>(null);
  protected readonly message = signal<string | null>(null);
  protected readonly messageIsError = signal(false);

  protected readonly figures = computed(() => {
    const list = this.users() ?? [];
    return [
      { key: '', label: 'Tous', value: list.length },
      ...Object.entries(PERSON_TYPES)
        .map(([key, label]) => ({ key, label, value: list.filter((u) => u.personType === key).length }))
        .filter((f) => f.value > 0),
    ];
  });

  // Pop-ups
  protected readonly edited = signal<UserAccount | null>(null);
  protected editForm = { email: '', firstName: '', lastName: '' };
  /** The password just reset, shown once. */
  protected readonly newPassword = signal<{ username: string; password: string } | null>(null);
  protected readonly rolesOpen = signal(false);
  protected readonly creating = signal(false);
  protected readonly createError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly created = signal<CreatedUser | null>(null);
  protected readonly createdOpen = signal(false);
  protected readonly copied = signal(false);

  protected newUser = { ...EMPTY_USER };
  protected roleId = '';
  /** The teachers or students the new account can be linked to (loaded when that type is chosen). */
  protected readonly people = signal<PersonOption[]>([]);
  protected studentSearch = '';

  constructor() {
    this.load();
    this.api.get<RoleSummary[]>('/administration/roles').subscribe({ next: (roles) => this.roles.set(roles) });
  }

  // shortcut: loads the first 100 accounts and filters them here; page through the API past a few hundred accounts.
  protected load(): void {
    this.api.get<PageResponse<UserAccount>>('/administration/users', { size: 100 }).subscribe({
      next: (page) => this.users.set(page.content),
      error: (e) => this.show(errorMessage(e), true),
    });
  }

  protected openRoles(user: UserAccount): void {
    this.api.get<UserDetail>(`/administration/users/${user.id}`).subscribe({
      next: (detail) => {
        this.selected.set(detail);
        this.roleId = '';
        this.rolesOpen.set(true);
      },
      error: (e) => this.show(errorMessage(e), true),
    });
  }

  protected startCreate(): void {
    this.newUser = { ...EMPTY_USER };
    this.people.set([]);
    this.studentSearch = '';
    this.createError.set(null);
    this.creating.set(true);
  }

  protected onTypeChange(): void {
    this.newUser.personId = '';
    this.people.set([]);
    if (this.newUser.personType === 'TEACHER') {
      this.api.get<{ id: string; person: { firstName: string; lastName: string } }[]>('/pedagogie/teachers').subscribe({
        next: (list) =>
          this.people.set(list.map((t) => ({ id: t.id, label: `${t.person.lastName} ${t.person.firstName}` }))),
        error: (e) => this.createError.set(errorMessage(e)),
      });
    } else if (this.newUser.personType === 'STUDENT') {
      this.searchStudents();
    }
  }

  protected searchStudents(): void {
    const search = this.studentSearch.trim();
    this.api.get<PageResponse<Student>>('/scolarite/students', { search, size: 20 }).subscribe({
      next: (page) =>
        this.people.set(
          page.content.map((s) => ({
            id: s.id,
            label: `${s.person.lastName} ${s.person.firstName} · ${s.matricule}`,
            email: s.person.email,
            firstName: s.person.firstName ?? undefined,
            lastName: s.person.lastName ?? undefined,
          })),
        ),
      error: (e) => this.createError.set(errorMessage(e)),
    });
  }

  /** Choosing a student fills in the name and e-mail already known. */
  protected onPersonChange(): void {
    const person = this.people().find((p) => p.id === this.newUser.personId);
    if (person?.firstName) {
      this.newUser.firstName ||= person.firstName;
      this.newUser.lastName ||= person.lastName ?? '';
      this.newUser.email ||= person.email ?? '';
    }
  }

  protected canSubmit(): boolean {
    const u = this.newUser;
    return (
      !!u.username.trim() &&
      !!u.email.trim() &&
      !!u.firstName.trim() &&
      !!u.lastName.trim() &&
      (u.personType === 'STAFF' || !!u.personId)
    );
  }

  protected create(): void {
    if (!this.canSubmit() || this.saving()) {
      return;
    }
    const u = this.newUser;
    const body = {
      username: u.username.trim(),
      email: u.email.trim(),
      firstName: u.firstName.trim(),
      lastName: u.lastName.trim(),
      personType: u.personType,
      personId: u.personType === 'STAFF' ? null : u.personId,
      roleId: u.roleId || null,
    };
    this.saving.set(true);
    this.api.post<CreatedUser>('/administration/users', body).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.creating.set(false);
        this.copied.set(false);
        this.created.set(result);
        this.createdOpen.set(true);
        this.load();
      },
      error: (e) => {
        this.saving.set(false);
        this.createError.set(errorMessage(e));
      },
    });
  }

  protected copyPassword(password: string): void {
    navigator.clipboard?.writeText(password).then(
      () => this.copied.set(true),
      () => undefined,
    );
  }

  protected assign(user: UserAccount): void {
    this.api.postWithResponse(`/administration/users/${user.id}/roles`, { roleId: this.roleId }).subscribe({
      next: (response: HttpResponse<unknown>) => {
        this.show(
          response.status === 202 ? 'Demande créée : un Super Admin doit l’approuver.' : 'Rôle attribué.',
          false,
        );
        this.roleId = '';
        this.refreshRoles(user);
      },
      error: (e) => this.show(errorMessage(e), true),
    });
  }

  protected removeRole(detail: UserDetail, role: RoleSummary): void {
    this.api.delete(`/administration/users/${detail.user.id}/roles/${role.id}`).subscribe({
      next: () => {
        this.show(`Rôle « ${role.name} » retiré.`, false);
        this.refreshRoles(detail.user);
      },
      error: (e) => this.show(errorMessage(e), true),
    });
  }

  private refreshRoles(user: UserAccount): void {
    this.load();
    this.api.get<UserDetail>(`/administration/users/${user.id}`).subscribe({
      next: (detail) => this.selected.set(detail),
      error: (e) => this.show(errorMessage(e), true),
    });
  }

  private show(text: string, isError: boolean): void {
    this.message.set(text);
    this.messageIsError.set(isError);
  }

  protected userActions(u: UserAccount): (RowAction | null)[] {
    const ref = { type: 'UserAccount', id: u.id, what: `le compte ${u.username}` };
    const done = () => this.load();
    const own = this.session.me()?.userId === u.id ? 'votre propre compte' : null;
    const active = (value: boolean) => () => this.api.put(`/administration/users/${u.id}/active`, { active: value });
    return [
      { kind: 'roles', run: () => this.openRoles(u) },
      this.act.edit(ref, () => this.startEdit(u)),
      this.canWrite ? { kind: 'password', run: () => void this.resetPassword(u), off: own } : null,
      u.active
        ? this.act.call(ref, 'deactivate', active(false), done, {
            confirm: `Désactiver ${ref.what} ? La personne ne pourra plus se connecter.`,
            off: own,
          })
        : this.act.call(ref, 'activate', active(true), done),
      this.act.remove(ref, done, own, `/administration/users/${u.id}`),
    ];
  }

  private startEdit(u: UserAccount): void {
    this.editForm = { email: u.email ?? '', firstName: '', lastName: '' };
    this.edited.set(u);
  }

  protected saveUser(u: UserAccount): void {
    this.api.put(`/administration/users/${u.id}`, this.editForm).subscribe({
      next: () => {
        this.edited.set(null);
        this.act.say(`Compte ${u.username} enregistré.`);
        this.load();
      },
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  private async resetPassword(u: UserAccount): Promise<void> {
    const sure = await this.confirm.ask({
      title: 'Réinitialiser le mot de passe',
      message: `${u.username} ne pourra plus se connecter avec son mot de passe actuel.`,
      confirmLabel: 'Réinitialiser',
      danger: true,
    });
    if (!sure) {
      return;
    }
    this.api.post<{ temporaryPassword: string }>(`/administration/users/${u.id}/reset-password`, {}).subscribe({
      next: (r) => {
        this.copied.set(false);
        this.newPassword.set({ username: u.username, password: r.temporaryPassword });
      },
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }
}
