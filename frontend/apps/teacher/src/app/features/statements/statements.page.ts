import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  ApiService,
  JURY_SEAT,
  LiveService,
  PRESENCE,
  STATEMENT_STATUS,
  Statement,
  errorMessage,
  minutesText,
  monthKey,
  monthName,
  monthsBetween,
  shortTime,
} from '@edu/core';
import { MonthState, claimLines, statusHelp } from './statements.model';

interface Period {
  startDate: string;
  endDate: string;
}

/**
 * États de réalisation: the teacher checks each month of his work (sessions, invigilations, PFE students, juries),
 * then validates it or flags the wrong lines with a comment. The direction approves the month; only approved months
 * are paid at the end of the semester.
 */
@Component({
  selector: 'edu-statements-page',
  imports: [DatePipe, DecimalPipe, FormsModule],
  templateUrl: './statements.page.html',
})
export class StatementsPage {
  private readonly api = inject(ApiService);

  protected readonly statuses = STATEMENT_STATUS;
  protected readonly presence = PRESENCE;
  protected readonly seats = JURY_SEAT;
  protected readonly time = shortTime;
  protected readonly minutes = minutesText;
  protected readonly monthName = monthName;
  protected readonly help = statusHelp;

  protected readonly months = signal<string[]>([]);
  protected readonly states = signal<MonthState[]>([]);
  protected readonly month = signal(monthKey(new Date().getFullYear(), new Date().getMonth() + 1));
  protected readonly statement = signal<Statement | null>(null);
  /** The flagged lines and what is wrong with each. */
  protected readonly flags = signal<Record<string, string>>({});
  protected comment = '';
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly flagCount = computed(() => Object.keys(this.flags()).length);
  protected readonly flagsComplete = computed(() => Object.values(this.flags()).every((c) => c.trim().length > 0));
  protected readonly open = computed(() => this.statement()?.status === 'OPEN');

  constructor() {
    this.api.get<Period[]>('/teacher/periods').subscribe({
      next: (periods) => {
        if (periods.length > 0) {
          const from = periods.map((p) => p.startDate).sort()[0];
          const to = periods.map((p) => p.endDate).sort()[periods.length - 1];
          this.months.set(monthsBetween(from, to));
        }
      },
    });
    this.loadStates();
    this.load();
    // The direction approving or sending a month back arrives as a notification.
    inject(LiveService)
      .notifications.pipe(takeUntilDestroyed())
      .subscribe((n) => {
        if (n.targetType === 'TeacherStatement') {
          this.loadStates();
          this.load();
        }
      });
  }

  protected choose(month: string): void {
    this.month.set(month);
    this.notice.set(null);
    this.load();
  }

  protected stateOf(month: string): MonthState | undefined {
    return this.states().find((s) => monthKey(s.year, s.month) === month);
  }

  protected shortMonth(key: string): string {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'short' });
  }

  protected isFlagged(kind: 'TEACHING' | 'INVIGILATION', id: string): boolean {
    return `${kind}:${id}` in this.flags();
  }

  protected toggle(kind: 'TEACHING' | 'INVIGILATION', id: string): void {
    const key = `${kind}:${id}`;
    const next = { ...this.flags() };
    if (key in next) {
      delete next[key];
    } else {
      next[key] = '';
    }
    this.flags.set(next);
  }

  protected flagText(kind: 'TEACHING' | 'INVIGILATION', id: string): string {
    return this.flags()[`${kind}:${id}`] ?? '';
  }

  protected setFlag(kind: 'TEACHING' | 'INVIGILATION', id: string, text: string): void {
    this.flags.set({ ...this.flags(), [`${kind}:${id}`]: text });
  }

  /** Valider le mois: everything is right. */
  protected approve(): void {
    this.send(`/teacher/statements/${this.month()}/approve`, { comment: this.comment }, 'Mois validé. Merci.');
  }

  /** Retire son approbation, tant que la direction n'a pas approuvé le mois. */
  protected withdraw(): void {
    this.send(
      `/teacher/statements/${this.month()}/withdraw`,
      {},
      'Approbation retirée : vous pouvez vérifier et répondre à nouveau.',
    );
  }

  /** Envoie les lignes signalées avec leurs commentaires. */
  protected claim(): void {
    this.send(
      `/teacher/statements/${this.month()}/claim`,
      { lines: claimLines(this.flags()), comment: this.comment },
      "Réclamation envoyée. L'administration corrige et vous renverra le mois.",
    );
  }

  private send(path: string, body: object, done: string): void {
    this.sending.set(true);
    this.api.post<Statement>(path, body).subscribe({
      next: (s) => {
        this.sending.set(false);
        this.error.set(null);
        this.notice.set(done);
        this.flags.set({});
        this.statement.set(s);
        this.loadStates();
      },
      error: (e) => {
        this.sending.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  private load(): void {
    this.statement.set(null);
    this.flags.set({});
    this.api.get<Statement>(`/teacher/statements/${this.month()}`).subscribe({
      next: (s) => {
        this.statement.set(s);
        this.comment = s.teacherComment ?? '';
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadStates(): void {
    this.api.get<MonthState[]>('/teacher/statements').subscribe({ next: (list) => this.states.set(list) });
  }
}
