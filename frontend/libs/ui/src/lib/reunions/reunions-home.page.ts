import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, SessionService, errorMessage } from '@edu/core';
import { IconComponent } from '../icon/icon.component';
import { ModalComponent } from '../modal/modal.component';
import { toastSignal } from '../toast/toast.service';
import {
  ACTION_LABEL,
  ActionStatus,
  Dashboard,
  MINUTES_LABEL,
  MeetingAction,
  MeetingRow,
  MeetingType,
  PRIORITY_LABEL,
  RESPONSE_LABEL,
  STATUS_LABEL,
  actionTone,
  day,
  hhmm,
  minutesTone,
  responseTone,
  statusTone,
  when,
} from './reunions.model';

/**
 * « Mes réunions »: what concerns the signed-in person (back office and teacher portal). The meetings to come and
 * those to answer, the minutes to write or to read again, their actions (overdue ones first), the meetings held,
 * and their calendar address for Google Calendar, Outlook or Teams.
 */
@Component({
  selector: 'edu-reunions-home-page',
  imports: [FormsModule, RouterLink, IconComponent, ModalComponent],
  templateUrl: './reunions-home.page.html',
})
export class ReunionsHomePage {
  private readonly api = inject(ApiService);
  protected readonly session = inject(SessionService);

  protected readonly data = signal<Dashboard | null>(null);
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');
  protected readonly calendarOpen = signal(false);
  protected readonly feedUrl = signal<string | null>(null);
  protected readonly types = signal<MeetingType[]>([]);
  protected importTypeId = '';
  protected importFile: File | null = null;

  protected readonly actionLabel = ACTION_LABEL;
  protected readonly priorityLabel = PRIORITY_LABEL;
  protected readonly statuses = Object.keys(ACTION_LABEL) as ActionStatus[];
  protected readonly actionTone = actionTone;
  protected readonly day = day;
  protected readonly canCreate = computed(() => this.session.can('Meeting', 'CREATE'));
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly responseLabel = RESPONSE_LABEL;
  protected readonly minutesLabel = MINUTES_LABEL;
  protected readonly statusTone = statusTone;
  protected readonly responseTone = responseTone;
  protected readonly minutesTone = minutesTone;
  protected readonly when = when;
  protected readonly actions = computed(() =>
    [...(this.data()?.myActions ?? [])].sort((a, b) => Number(b.overdue) - Number(a.overdue)),
  );

  /** The meetings card shows the meetings to come or those held. */
  protected readonly tab = signal<'upcoming' | 'past'>('upcoming');
  protected readonly meetings = computed(() => (this.tab() === 'upcoming' ? this.data()?.upcoming : this.data()?.past) ?? []);
  /** The actions card shows every action of mine, or the overdue ones. */
  protected readonly actionFilter = signal<'all' | 'overdue'>('all');
  protected readonly shownActions = computed(() =>
    this.actionFilter() === 'overdue' ? this.actions().filter((a) => a.overdue) : this.actions(),
  );
  /** What waits for me: invitations to answer and minutes to write or to read again. */
  protected readonly todoCount = computed(() => {
    const d = this.data();
    return d ? d.toAnswer.length + d.minutesToWrite.length + d.minutesToReview.length : 0;
  });
  /** "Prochaine : mar. 15 déc. · 14h00", under the count of meetings to come. */
  protected readonly nextHint = computed(() => {
    const next = this.data()?.upcoming[0];
    return next ? `Prochaine : ${this.part(next.meetingDate, 'short')} · ${hhmm(next.startsAt)}` : 'Rien de prévu';
  });
  private readonly todayKey = new Date().toLocaleDateString('sv-SE');

  constructor() {
    this.load();
  }

  protected load(): void {
    this.api.get<Dashboard>('/reunions/dashboard').subscribe({
      next: (d) => this.data.set(d),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected setStatus(a: MeetingAction, status: ActionStatus): void {
    this.api.post(`/reunions/actions/${a.id}/status`, { status }).subscribe({
      next: () => {
        this.notice.set(`Action « ${a.description} » : ${ACTION_LABEL[status]}.`);
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  /** A piece of a date for the date block: "mar.", "15", "déc.", or "mar. 15 déc." for short. */
  protected part(date: string, piece: 'weekday' | 'day' | 'month' | 'short'): string {
    const d = new Date(date + 'T00:00:00');
    if (piece === 'day') {
      return String(d.getDate());
    }
    if (piece === 'short') {
      return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
    }
    return d.toLocaleDateString('fr-FR', piece === 'weekday' ? { weekday: 'short' } : { month: 'short' });
  }

  protected isToday(date: string): boolean {
    return date === this.todayKey;
  }

  protected hours(m: MeetingRow): string {
    return `${hhmm(m.startsAt)} – ${hhmm(m.endsAt)}`;
  }

  /** The tag colour of a badge class: "badge-success" gives "ok". */
  protected tone(badge: string): string {
    return (
      { 'badge-success': 'ok', 'badge-warning': 'warn', 'badge-danger': 'bad', 'badge-info': 'info' }[badge] ?? 'neutral'
    );
  }

  /** A summary card brings its section into view, on the right tab or filter. */
  protected goTo(id: string, tab?: 'upcoming' | 'past', filter?: 'all' | 'overdue'): void {
    if (tab) {
      this.tab.set(tab);
    }
    if (filter) {
      this.actionFilter.set(filter);
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected openCalendar(): void {
    this.calendarOpen.set(true);
    this.api.get<{ path: string }>('/reunions/calendar/feed').subscribe({
      next: (f) => this.feedUrl.set(this.api.absoluteUrl(f.path)),
      error: (e) => this.error.set(errorMessage(e)),
    });
    if (this.canCreate() && !this.types().length) {
      this.api.get<MeetingType[]>('/reunions/types').subscribe((t) => this.types.set(t.filter((x) => x.active)));
    }
  }

  protected resetFeed(): void {
    this.api.post<{ path: string }>('/reunions/calendar/feed/reset', {}).subscribe({
      next: (f) => {
        this.feedUrl.set(this.api.absoluteUrl(f.path));
        this.notice.set("Nouvelle adresse : l'ancienne ne fonctionne plus.");
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected copyFeed(): void {
    const url = this.feedUrl();
    if (url) {
      void navigator.clipboard?.writeText(url);
      this.notice.set('Adresse copiée.');
    }
  }

  protected pickFile(event: Event): void {
    this.importFile = (event.target as HTMLInputElement).files?.[0] ?? null;
  }

  protected importIcs(): void {
    if (!this.importFile || !this.importTypeId) {
      return;
    }
    const form = new FormData();
    form.append('file', this.importFile);
    form.append('typeId', this.importTypeId);
    this.api
      .postForm<{ created: number; updated: number; skipped: number }>('/reunions/calendar/import', form)
      .subscribe({
        next: (r) => {
          this.notice.set(`${r.created} réunion(s) importée(s), ${r.updated} mise(s) à jour, ${r.skipped} ignorée(s).`);
          this.calendarOpen.set(false);
          this.load();
        },
        error: (e) => this.error.set(errorMessage(e)),
      });
  }
}
