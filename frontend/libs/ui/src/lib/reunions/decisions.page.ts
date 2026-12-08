import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '@edu/core';
import { EmptyStateComponent } from '../empty-state/empty-state.component';
import { IconComponent } from '../icon/icon.component';
import { toastSignal } from '../toast/toast.service';
import {
  DECISION_LABEL,
  Decision,
  DecisionStatus,
  RaaTag,
  StructuralProject,
  day,
  decisionTone,
  query,
  saveBlob,
} from './reunions.model';

/**
 * The register of the decisions taken in meetings (Decision READ): status (en attente, validée, mise en œuvre),
 * project, RAA tags, period, with the CSV export. The status is changed on the meeting's page.
 */
@Component({
  selector: 'edu-decisions-page',
  imports: [FormsModule, RouterLink, IconComponent, EmptyStateComponent],
  templateUrl: './decisions.page.html',
})
export class DecisionsPage {
  private readonly api = inject(ApiService);

  protected readonly error = toastSignal('error');
  protected readonly rows = signal<Decision[] | null>(null);
  protected readonly projects = signal<StructuralProject[]>([]);
  protected readonly tags = signal<RaaTag[]>([]);
  protected readonly statuses = Object.keys(DECISION_LABEL) as DecisionStatus[];
  protected readonly label = DECISION_LABEL;
  protected readonly tone = decisionTone;
  protected readonly day = day;
  protected readonly counts = computed(() => {
    const rows = this.rows() ?? [];
    return Object.fromEntries(this.statuses.map((s) => [s, rows.filter((d) => d.status === s).length])) as Record<DecisionStatus, number>;
  });

  protected f = { status: '', projectId: '', tagId: '', from: '', to: '' };

  constructor() {
    this.api.get<StructuralProject[]>('/reunions/projects').subscribe((p) => this.projects.set(p));
    this.api.get<RaaTag[]>('/reunions/tags').subscribe((t) => this.tags.set(t));
    this.load();
  }

  protected load(): void {
    this.api.get<Decision[]>('/reunions/decisions', query(this.f)).subscribe({
      next: (r) => this.rows.set(r),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected export(): void {
    this.api.getBlob('/reunions/exports/decisions.csv', query(this.f)).subscribe((b) => saveBlob(b, 'decisions.csv'));
  }
}
