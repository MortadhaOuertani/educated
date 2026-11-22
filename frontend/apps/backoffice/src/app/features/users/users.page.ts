import { HttpResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, PageResponse, RoleSummary, SessionService, UserAccount, errorMessage } from '@edu/core';
import { UserDetail } from './users.model';

/** Users: find an account, see its roles, give or remove a role, deactivate the account. */
@Component({
  selector: 'edu-users-page',
  imports: [FormsModule],
  templateUrl: './users.page.html',
})
export class UsersPage {
  private readonly api = inject(ApiService);
  protected readonly personTypes: Record<string, string> = {
    STUDENT: 'Apprenant',
    TEACHER: 'Enseignant',
    STAFF: 'Personnel',
    GUARDIAN: 'Responsable',
  };
  protected readonly canWrite = inject(SessionService).can('UserAccount', 'WRITE');

  protected readonly users = signal<UserAccount[]>([]);
  protected readonly roles = signal<RoleSummary[]>([]);
  protected readonly selected = signal<UserDetail | null>(null);
  protected readonly message = signal<string | null>(null);
  protected readonly messageIsError = signal(false);
  protected search = '';
  protected roleId = '';

  constructor() {
    this.load();
    this.api.get<RoleSummary[]>('/administration/roles').subscribe({ next: (roles) => this.roles.set(roles) });
  }

  protected load(): void {
    this.api.get<PageResponse<UserAccount>>('/administration/users', { search: this.search, size: 50 }).subscribe({
      next: (page) => this.users.set(page.content),
      error: (e) => this.show(errorMessage(e), true),
    });
  }

  protected open(user: UserAccount): void {
    this.api.get<UserDetail>(`/administration/users/${user.id}`).subscribe({
      next: (detail) => this.selected.set(detail),
      error: (e) => this.show(errorMessage(e), true),
    });
  }

  protected roleNames(detail: UserDetail): string {
    return detail.roles.map((r) => r.name).join(', ') || 'aucun';
  }

  protected assign(user: UserAccount): void {
    this.api
      .postWithResponse(`/administration/users/${user.id}/roles`, {
        roleId: this.roleId,
      })
      .subscribe({
        next: (response: HttpResponse<unknown>) => {
          this.show(
            response.status === 202 ? 'Demande créée : un autre Super Admin doit l’approuver.' : 'Rôle attribué.',
            false,
          );
          this.roleId = '';
          this.open(user);
        },
        error: (e) => this.show(errorMessage(e), true),
      });
  }

  protected removeRole(detail: UserDetail, role: RoleSummary): void {
    this.api.delete(`/administration/users/${detail.user.id}/roles/${role.id}`).subscribe({
      next: () => {
        this.show(`Rôle « ${role.name} » retiré.`, false);
        this.open(detail.user);
      },
      error: (e) => this.show(errorMessage(e), true),
    });
  }

  protected setActive(detail: UserDetail, active: boolean): void {
    this.api.put(`/administration/users/${detail.user.id}/active`, { active }).subscribe({
      next: () => {
        this.show(active ? 'Compte réactivé.' : 'Compte désactivé : la personne ne peut plus se connecter.', false);
        this.open(detail.user);
        this.load();
      },
      error: (e) => this.show(errorMessage(e), true),
    });
  }

  private show(text: string, isError: boolean): void {
    this.message.set(text);
    this.messageIsError.set(isError);
  }
}
