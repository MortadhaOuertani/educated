import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  ApiService,
  JURY_SEAT,
  LiveService,
  PRESENCE,
  STATEMENT_STATUS,
  SessionService,
  Statement,
  StatementSummary,
  errorMessage,
  minutesText,
  monthName,
  monthStarted,
  shiftMonth,
  shortTime,
} from '@edu/core';
import { ConfirmService, IconComponent, ModalComponent, RowAction, RowActionsComponent } from '@edu/ui';
import { Observable } from 'rxjs';
import { RecordActions } from '../../shared/record-actions.service';
import { CurrentYearService } from '../../core/current-year.service';

type Part = 'teaching' | 'invigilations' | 'meetings' | 'internships' | 'comments';

/** A line whose counted minutes the staff correct: a session or an invigilation. */
interface Correction {
  kind: 'TEACHING' | 'INVIGILATION';
  sourceId: string;
  label: string;
  recorded: number | null;
  minutes: number | null;
}

/**
 * Éditer l'état de réalisation: a teacher's month, as in the old system. The summary per kind of work (teaching,
 * invigilation, meetings, internships), then each part in detail: the sessions with their attendance call and
 * presence, the invigilations, the PFE students and juries, the comments. The staff correct a duration, send the
 * month back to the teacher after a claim, approve or disapprove it. Arrows move to the previous or next teacher
 * and month.
 */
@Component({
  selector: 'edu-statement-page',
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, IconComponent, ModalComponent, RowActionsComponent],
  templateUrl: './statement.page.html',
})
export class StatementPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly actions = inject(RecordActions);

  protected readonly statuses = STATEMENT_STATUS;
  protected readonly presence = PRESENCE;
  protected readonly seats = JURY_SEAT;
  protected readonly time = shortTime;
  protected readonly minutes = minutesText;

  protected readonly teacherId = signal('');
  protected readonly month = signal('');
  /** The months the arrows go through: those of the years ticked in the top bar, up to this month. */
  private readonly yearService = inject(CurrentYearService);
  protected readonly noPrevMonth = computed(() => !this.monthBeside(-1));
  protected readonly noNextMonth = computed(() => !this.monthBeside(1));
  protected readonly statement = signal<Statement | null>(null);
  /** The teachers of the month, in the list's order, for the arrows. */
  private readonly teachers = signal<StatementSummary[]>([]);
  protected readonly part = signal<Part>('teaching');
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly correction = signal<Correction | null>(null);
  protected directionComment = '';

  protected readonly canWrite = this.session.can('TeacherStatement', 'WRITE');
  /** Only the Super Admin may approve a month the teacher has not validated. */
  protected readonly superAdmin = computed(() => !!this.session.me()?.administrative);
  protected readonly monthTitle = computed(() => (this.month() ? monthName(this.month()) : ''));
  protected readonly monthShort = computed(() => {
    const [y, m] = this.month().split('-').map(Number);
    return y ? new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'short' }) : '';
  });
  protected readonly position = computed(() => this.teachers().findIndex((t) => t.teacherId === this.teacherId()));
  protected readonly parts = computed(() => {
    const s = this.statement();
    return [
      { key: 'teaching' as Part, label: 'Enseignement', count: s?.sessions.length ?? 0 },
      { key: 'invigilations' as Part, label: 'Surveillances', count: s?.invigilations.length ?? 0 },
      { key: 'meetings' as Part, label: 'Réunions', count: 0 },
      { key: 'internships' as Part, label: 'Stages', count: (s?.supervisions.length ?? 0) + (s?.defenses.length ?? 0) },
      // The teacher's and the direction's comments, and each line the teacher claimed.
      {
        key: 'comments' as Part,
        label: 'Commentaires',
        count: [s?.teacherComment, s?.directionComment].filter(Boolean).length + (s?.claims ?? 0),
      },
    ];
  });
  /** A month still to come: nobody approves it or reminds the teacher about it yet. */
  protected readonly started = computed(() => !!this.month() && monthStarted(this.month()));
  protected readonly notStarted = 'Ce mois n’a pas encore commencé';
  /** Changes are closed once the direction approved the month. */
  protected readonly locked = computed(() => this.statement()?.status === 'APPROVED');

  constructor() {
    this.yearService.load();
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        const month = params.get('month') ?? '';
        const monthChanged = month !== this.month();
        this.teacherId.set(params.get('teacherId') ?? '');
        this.month.set(month);
        this.notice.set(null);
        this.error.set(null);
        this.load();
        if (monthChanged) {
          this.loadTeachers();
        }
      });
    inject(LiveService)
      .work.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((work) => {
        // The teacher answered, or read the reminder (the "pas encore lu" button turns back).
        if (work.kind === 'TeacherStatement' || work.kind === 'TeacherStatementRead') {
          this.load();
        }
      });
  }

  protected path(): string {
    return `/finances/statements/${this.teacherId()}/${this.month()}`;
  }

  /** Previous or next month of the same teacher, in the ticked years (the years not ticked are skipped). */
  protected stepMonth(by: number): void {
    const target = this.monthBeside(by);
    if (target) {
      void this.router.navigate(['/honoraires/etats', this.teacherId(), target]);
    }
  }

  /** The month before or after the one shown among the ticked years' months; without them, the next calendar month. */
  private monthBeside(by: number): string | null {
    const months = this.yearService.months();
    const month = this.month();
    if (!months.length) {
      return month ? shiftMonth(month, by) : null;
    }
    const index = months.indexOf(month);
    if (index >= 0) {
      return months[index + by] ?? null;
    }
    // A month outside the ticked years: the nearest one on that side.
    const side = by < 0 ? months.filter((m) => m < month).pop() : months.find((m) => m > month);
    return side ?? null;
  }

  /** Previous or next teacher, same month. */
  protected stepTeacher(by: number): void {
    const next = this.teachers()[this.position() + by];
    if (next) {
      void this.router.navigate(['/honoraires/etats', next.teacherId, this.month()]);
    }
  }

  protected refresh(): void {
    this.load();
    this.notice.set('État actualisé.');
  }

  /** Whether the month is in this state (outside the template's narrowing by @switch). */
  protected isStatus(status: string): boolean {
    return this.statement()?.status === status;
  }

  /** Approuver (direction): only once the teacher validated the month. */
  protected async approve(): Promise<void> {
    const s = this.statement();
    if (!s) {
      return;
    }
    if (s.status !== 'TEACHER_APPROVED') {
      this.notice.set(null);
      this.error.set("Attendez que l'enseignant valide son mois avant de l'approuver.");
      return;
    }
    const ok = await this.confirm.ask({
      title: 'Approuver le mois',
      message: `Approuver ${this.monthTitle()} de ${s.teacherName} (${s.totalAmount.toFixed(3)} DT) ? Il sera payé avec le semestre.`,
      confirmLabel: 'Approuver',
    });
    if (ok) {
      this.run(this.api.post<Statement>(this.path() + '/approve', {}), 'Mois approuvé par la direction.');
    }
  }

  /** Valider pour l'enseignant (Super Admin only): the teacher's approval, in his place. */
  protected async validateForTeacher(): Promise<void> {
    const s = this.statement();
    if (!s) {
      return;
    }
    const ok = await this.confirm.ask({
      title: "Approuver pour l'enseignant",
      message: `Approuver ${this.monthTitle()} à la place de ${s.teacherName} ? La direction pourra ensuite l'approuver.`,
      confirmLabel: 'Approuver',
    });
    if (ok) {
      this.run(this.api.post<Statement>(this.path() + '/teacher-approve', {}), "Mois approuvé pour l'enseignant.");
    }
  }

  /** Désapprouver enseignant (Super Admin only): the month waits for the teacher again. */
  protected async unvalidateForTeacher(): Promise<void> {
    const s = this.statement();
    if (!s) {
      return;
    }
    const ok = await this.confirm.ask({
      title: "Désapprouver pour l'enseignant",
      message: `Retirer l'approbation de ${s.teacherName} pour ${this.monthTitle()} ? Le mois attendra de nouveau l'enseignant.`,
      confirmLabel: 'Désapprouver',
      danger: true,
    });
    if (ok) {
      this.run(
        this.api.post<Statement>(this.path() + '/teacher-disapprove', {}),
        "Approbation de l'enseignant retirée.",
      );
    }
  }

  protected async disapprove(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Désapprouver le mois',
      message: `Retirer l'approbation de ${this.monthTitle()} ? Il ne sera plus payé tant qu'il n'est pas approuvé.`,
      confirmLabel: 'Désapprouver',
      danger: true,
    });
    if (ok) {
      this.run(this.api.post<Statement>(this.path() + '/disapprove', {}), 'Approbation retirée.');
    }
  }

  /** Re-notifier l'enseignant: a reminder that his month waits for his approval. */
  protected remind(): void {
    const s = this.statement();
    if (!s || s.reminderSentAt) {
      return;
    }
    this.busy.set(true);
    this.api.post<Statement>(this.path() + '/remind', {}).subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.show(updated);
        this.error.set(null);
        this.notice.set(null);
        this.actions.say(`Notification envoyée à ${s.teacherName} : il doit approuver ${this.monthTitle()}.`);
      },
      error: (e) => {
        this.busy.set(false);
        this.actions.say(errorMessage(e), true);
      },
    });
  }

  protected async reopen(): Promise<void> {
    const ok = await this.confirm.ask({
      title: "Re-notifier l'enseignant",
      message:
        "L'enseignant reçoit une notification et doit vérifier le mois à nouveau. Ses réclamations sont considérées traitées.",
      confirmLabel: 'Re-notifier',
    });
    if (ok) {
      this.run(
        this.api.post<Statement>(this.path() + '/reopen', {}),
        "L'enseignant est notifié : il doit vérifier le mois à nouveau.",
      );
    }
  }

  protected saveComment(): void {
    this.run(
      this.api.put<Statement>(this.path() + '/comment', { comment: this.directionComment }),
      'Commentaire enregistré.',
    );
  }

  protected editSession(id: string): void {
    const line = this.statement()?.sessions.find((l) => l.sessionId === id);
    if (line) {
      this.correction.set({
        kind: 'TEACHING',
        sourceId: id,
        label: `${line.subject ?? 'Séance'} du ${new Date(line.date).toLocaleDateString('fr-FR')}`,
        recorded: line.recordedMinutes,
        minutes: line.countedMinutes,
      });
    }
  }

  protected editInvigilation(id: string): void {
    const line = this.statement()?.invigilations.find((l) => l.invigilationId === id);
    if (line) {
      this.correction.set({
        kind: 'INVIGILATION',
        sourceId: id,
        label: `Surveillance du ${new Date(line.date).toLocaleDateString('fr-FR')}`,
        recorded: line.recordedMinutes,
        minutes: line.countedMinutes,
      });
    }
  }

  /** Saves the corrected minutes, or puts back the recorded duration with `reset`. */
  protected saveCorrection(reset = false): void {
    const c = this.correction();
    if (!c) {
      return;
    }
    this.correction.set(null);
    this.run(
      this.api.put<Statement>(this.path() + '/items', {
        kind: c.kind,
        sourceId: c.sourceId,
        minutes: reset ? null : c.minutes,
      }),
      reset ? 'Durée enregistrée remise.' : 'Durée corrigée.',
    );
  }

  protected sessionActions(id: string, claimed: boolean): RowAction[] {
    return this.canWrite
      ? [
          {
            kind: 'edit',
            label: claimed ? 'Corriger la durée (réclamée)' : 'Corriger la durée',
            run: () => this.editSession(id),
            off: this.locked() ? 'mois approuvé' : null,
          },
        ]
      : [];
  }

  protected invigilationActions(id: string): RowAction[] {
    return this.canWrite
      ? [
          {
            kind: 'edit',
            label: 'Corriger la durée',
            run: () => this.editInvigilation(id),
            off: this.locked() ? 'mois approuvé' : null,
          },
        ]
      : [];
  }

  private run(request: Observable<Statement>, done: string): void {
    this.busy.set(true);
    request.subscribe({
      next: (s) => {
        this.busy.set(false);
        this.show(s);
        this.error.set(null);
        this.notice.set(done);
        this.loadTeachers();
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  private show(s: Statement): void {
    this.statement.set(s);
    this.directionComment = s.directionComment ?? '';
  }

  private load(): void {
    this.api.get<Statement>(this.path()).subscribe({
      next: (s) => this.show(s),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadTeachers(): void {
    this.api.get<StatementSummary[]>('/finances/statements', { month: this.month() }).subscribe({
      next: (list) => this.teachers.set(list),
    });
  }

  protected teacherCount(): number {
    return this.teachers().length;
  }
}
