import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '@edu/core';
import { toastSignal } from '../toast/toast.service';
import {
  ACTION_LABEL,
  CATEGORY_LABEL,
  Department,
  Governance,
  Group,
  MINUTES_LABEL,
  MeetingCategory,
  MeetingType,
  PRIORITY_LABEL,
  StructuralProject,
  actionTone,
  day,
  query,
} from './reunions.model';

/**
 * « Pilotage des réunions » for the managers (Meeting READ): the comptes rendus not validated after the meeting,
 * the decisions waiting for too long, the open actions and their age, and the counts by type, département,
 * organisateur and projet, over a period and with filters.
 */
@Component({
  selector: 'edu-governance-page',
  imports: [FormsModule, RouterLink],
  templateUrl: './governance.page.html',
})
export class GovernancePage {
  private readonly api = inject(ApiService);

  protected readonly error = toastSignal('error');
  protected readonly g = signal<Governance | null>(null);
  protected readonly types = signal<MeetingType[]>([]);
  protected readonly departments = signal<Department[]>([]);
  protected readonly projects = signal<StructuralProject[]>([]);
  protected readonly categories = Object.keys(CATEGORY_LABEL) as MeetingCategory[];
  protected readonly categoryLabel = CATEGORY_LABEL;
  protected readonly minutesLabel = MINUTES_LABEL;
  protected readonly actionLabel = ACTION_LABEL;
  protected readonly priorityLabel = PRIORITY_LABEL;
  protected readonly actionTone = actionTone;
  protected readonly day = day;

  protected f = { scope: 'all', from: '', to: '', typeId: '', category: '', departmentId: '', projectId: '', pendingSince: '' };
  protected groupBy: 'byType' | 'byDepartment' | 'byOrganizer' | 'byProject' = 'byType';

  protected readonly overdue = computed(() => (this.g()?.openActions ?? []).filter((a) => a.overdue).length);

  constructor() {
    this.api.get<MeetingType[]>('/reunions/types').subscribe((t) => this.types.set(t));
    this.api.get<Department[]>('/reunions/departments').subscribe((d) => this.departments.set(d));
    this.api.get<StructuralProject[]>('/reunions/projects').subscribe((p) => this.projects.set(p));
    this.load();
  }

  protected load(): void {
    this.api.get<Governance>('/reunions/governance', query(this.f)).subscribe({
      next: (g) => this.g.set(g),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected groups(): Group[] {
    return this.g()?.[this.groupBy] ?? [];
  }

  /** Share of the meetings held whose minutes are published. */
  protected rate(group: Group): string {
    return group.held ? `${Math.round((group.published * 100) / group.held)} %` : '—';
  }
}
