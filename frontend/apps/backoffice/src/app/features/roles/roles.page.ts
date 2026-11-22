import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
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
  emptyRule,
  layersFormOf,
  splitActions,
} from './roles.model';

/** Entities a type rule usually targets (any entity name of the backend can be typed). */
const COMMON_ENTITIES = [
  'Student',
  'DocumentRequest',
  'Sanction',
  'StudentAbsenceRequest',
  'AttendanceSheet',
  'Teacher',
  'StudyPlan',
  'Subject',
  'TeachingAssignment',
  'Timetable',
  'SessionOccurrence',
  'ExamSession',
  'GradeGrid',
  'ReportCard',
  'Internship',
  'DefenseSession',
  'Jury',
  'Defense',
  'Installment',
  'Payment',
  'FeeSchedule',
  'TeacherPayment',
  'Message',
  'News',
  'CanteenMenu',
  'Survey',
  'InfirmaryVisit',
  'EntryTicket',
  'AcademicYear',
  'SchoolClass',
  'Role',
  'UserAccount',
];

/**
 * Rôles: create a role and edit its layers (visible modules, rights per entity, denied actions). Sensitive changes
 * (policy, administrative flag) only create a request that a second Super Admin approves here.
 */
@Component({
  selector: 'edu-roles-page',
  imports: [DatePipe, FormsModule],
  templateUrl: './roles.page.html',
})
export class RolesPage {
  private readonly api = inject(ApiService);
  protected readonly session = inject(SessionService);

  protected readonly policies = POLICY_LABELS;
  protected readonly policyKeys = Object.keys(POLICY_LABELS) as PermissionPolicy[];
  protected readonly moduleLabels = MODULE_LABELS;
  protected readonly moduleKeys = Object.keys(MODULE_LABELS) as AppModule[];
  protected readonly states = STATE_LABELS;
  protected readonly stateKeys = Object.keys(STATE_LABELS);
  protected readonly changeTypes = CHANGE_TYPE;
  protected readonly entities = COMMON_ENTITIES;
  protected readonly canEdit = this.session.can('Role', 'WRITE');

  protected readonly roles = signal<RoleSummary[]>([]);
  protected readonly detail = signal<RoleDetail | null>(null);
  protected readonly requests = signal<ChangeRequest[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected form: LayersForm | null = null;
  protected newRole = { name: '', description: '', permissionPolicy: 'DENY_ALL_BY_DEFAULT' as PermissionPolicy };
  protected newEntity = '';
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
        this.requestedPolicy = detail.role.permissionPolicy;
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected createRole(): void {
    this.api.post<RoleSummary>('/administration/roles', this.newRole).subscribe({
      next: (created) => {
        this.newRole = { name: '', description: '', permissionPolicy: 'DENY_ALL_BY_DEFAULT' };
        this.done('Rôle créé : choisissez ses modules et ses droits.');
        this.loadRoles();
        this.open(created);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected toggleModule(module: AppModule, checked: boolean): void {
    if (!this.form) {
      return;
    }
    const others = this.form.visibleModules.filter((m) => m !== module);
    this.form.visibleModules = checked ? [...others, module] : others;
  }

  protected addRule(): void {
    const entity = this.newEntity.trim();
    if (!this.form || !entity || this.form.typePermissions.some((r) => r.targetType === entity)) {
      return;
    }
    this.form.typePermissions = [...this.form.typePermissions, emptyRule(entity)];
    this.newEntity = '';
  }

  protected removeRule(targetType: string): void {
    if (this.form) {
      this.form.typePermissions = this.form.typePermissions.filter((r) => r.targetType !== targetType);
    }
  }

  protected saveLayers(detail: RoleDetail): void {
    if (!this.form) {
      return;
    }
    const body = {
      description: this.form.description,
      visibleModules: this.form.visibleModules,
      typePermissions: this.form.typePermissions,
      navigationPermissions: detail.navigationPermissions,
      deniedActions: splitActions(this.form.deniedActions),
    };
    this.api.put<RoleDetail>(`/administration/roles/${detail.role.id}/layers`, body).subscribe({
      next: (saved) => {
        this.detail.set(saved);
        this.form = layersFormOf(saved);
        this.done('Rôle enregistré. Les droits changent à la prochaine connexion des utilisateurs.');
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected requestPolicy(detail: RoleDetail): void {
    const body = { changeType: 'CHANGE_POLICY', permissionPolicy: this.requestedPolicy };
    this.api.post(`/administration/roles/${detail.role.id}/change-requests`, body).subscribe({
      next: () => {
        this.done('Demande enregistrée : un second Super Admin doit l’approuver.');
        this.loadRequests();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected decide(request: ChangeRequest, approve: boolean): void {
    const path = `/administration/role-change-requests/${request.id}/${approve ? 'approve' : 'reject'}`;
    this.api.post(path, {}).subscribe({
      next: () => {
        this.done(approve ? 'Demande approuvée.' : 'Demande refusée.');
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
}
