import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, SessionService, errorMessage } from '@edu/core';
import { EmptyStateComponent } from '../empty-state/empty-state.component';
import { IconComponent } from '../icon/icon.component';
import { ModalComponent } from '../modal/modal.component';
import { toastSignal } from '../toast/toast.service';
import {
  ACTION_LABEL,
  ActionEvent,
  ActionStatus,
  MeetingAction,
  PRIORITY_LABEL,
  StructuralProject,
  actionTone,
  day,
  eventText,
  query,
  saveBlob,
} from './reunions.model';

/**
 * The follow-up of the actions decided in meetings (« Suivi des actions »): mine, or all of them with the
 * MeetingAction rights, filtered by status, project or overdue. Overdue ones stand out; the owner changes the status
 * and comments, with a file; every change stays in the history.
 */
@Component({
  selector: 'edu-actions-page',
  imports: [FormsModule, RouterLink, IconComponent, EmptyStateComponent, ModalComponent],
  templateUrl: './actions.page.html',
})
export class ActionsPage {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');
  protected readonly rows = signal<MeetingAction[] | null>(null);
  protected readonly projects = signal<StructuralProject[]>([]);
  protected readonly history = signal<{ action: MeetingAction; events: ActionEvent[] } | null>(null);
  protected readonly commenting = signal<MeetingAction | null>(null);

  protected readonly statuses = Object.keys(ACTION_LABEL) as ActionStatus[];
  protected readonly actionLabel = ACTION_LABEL;
  protected readonly priorityLabel = PRIORITY_LABEL;
  protected readonly actionTone = actionTone;
  protected readonly day = day;
  protected readonly eventText = eventText;
  protected readonly seesAll = computed(() => this.session.can('MeetingAction', 'READ'));
  protected readonly myUserId = computed(() => this.session.me()?.userId ?? null);
  protected readonly counts = computed(() => {
    const rows = this.rows() ?? [];
    return {
      total: rows.length,
      overdue: rows.filter((a) => a.overdue).length,
      blocked: rows.filter((a) => a.status === 'BLOCKED').length,
      done: rows.filter((a) => a.status === 'DONE').length,
    };
  });

  protected f = { scope: 'mine', status: '', projectId: '', overdue: '' };
  protected comment = '';
  protected file: File | null = null;

  constructor() {
    this.api.get<StructuralProject[]>('/reunions/projects').subscribe((p) => this.projects.set(p));
    this.load();
  }

  protected load(): void {
    this.api.get<MeetingAction[]>('/reunions/actions', query(this.f)).subscribe({
      next: (r) => this.rows.set([...r].sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.dueDate.localeCompare(b.dueDate))),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected export(): void {
    this.api.getBlob('/reunions/exports/actions.csv', query(this.f)).subscribe((b) => saveBlob(b, 'actions.csv'));
  }

  protected canChange(a: MeetingAction): boolean {
    return this.session.can('MeetingAction', 'WRITE') || a.ownerUserId === this.myUserId();
  }

  protected setStatus(a: MeetingAction, status: ActionStatus): void {
    this.api.post(`/reunions/actions/${a.id}/status`, { status }).subscribe({
      next: () => {
        this.notice.set(`Action : ${ACTION_LABEL[status]}.`);
        this.load();
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.load();
      },
    });
  }

  protected openComment(a: MeetingAction): void {
    this.comment = '';
    this.file = null;
    this.commenting.set(a);
  }

  protected pick(event: Event): void {
    this.file = (event.target as HTMLInputElement).files?.[0] ?? null;
  }

  protected send(): void {
    const a = this.commenting();
    if (!a) {
      return;
    }
    const form = new FormData();
    if (this.comment) form.append('comment', this.comment);
    if (this.file) form.append('file', this.file);
    this.api.postForm(`/reunions/actions/${a.id}/comments`, form).subscribe({
      next: () => {
        this.commenting.set(null);
        this.notice.set('Commentaire ajouté.');
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected openHistory(a: MeetingAction): void {
    this.api.get<ActionEvent[]>(`/reunions/actions/${a.id}/history`).subscribe({
      next: (events) => this.history.set({ action: a, events }),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected openFile(e: ActionEvent): void {
    const a = this.history()?.action;
    if (!a) {
      return;
    }
    this.api.get<{ url: string }>(`/reunions/actions/${a.id}/history/${e.id}/link`).subscribe({
      next: (l) => window.open(l.url, '_blank', 'noopener'),
      error: (err) => this.error.set(errorMessage(err)),
    });
  }
}
