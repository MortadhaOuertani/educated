import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  ApiService,
  LiveService,
  Statement,
  StatementSummary,
  errorMessage,
  minutesText,
  monthKey,
  monthName,
  monthStarted,
  semesterMonths,
  semesterName,
  shiftMonth,
} from '@edu/core';
import {
  Flag,
  LINE_REASONS,
  MONTH_REASONS,
  STATE,
  WORK_KIND,
  WorkKind,
  WorkRow,
  bySemester,
  claimRequest,
  hoursText,
  payLook,
  semesterRange,
  statusHelp,
  stepOf,
  weeksOf,
  workNote,
  workRows,
} from './statements.model';

type View = 'month' | 'history';
type KindFilter = 'all' | WorkKind;

/** The flag dialog: a line of the month (its key), or a problem on the whole month. */
interface Flagging {
  key: string | null;
  reason: string | null;
  comment: string;
}

/**
 * États de réalisation: the teacher checks each month of his work (sessions, invigilations, PFE students, juries),
 * then validates it or flags what is wrong (a line, or a problem on the month) with a comment. The direction
 * approves the month; only approved months are paid at the end of the semester (September to February, March to
 * August). "Historique" lists all his months by semester, paid ones and past semesters included, and validates
 * several months at once.
 */
@Component({
  selector: 'edu-statements-page',
  imports: [DatePipe, DecimalPipe, FormsModule],
  templateUrl: './statements.page.html',
})
export class StatementsPage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  protected readonly state = STATE;
  protected readonly kinds = WORK_KIND;
  protected readonly pay = payLook;
  protected readonly note = workNote;
  protected readonly hours = hoursText;
  protected readonly monthName = monthName;
  protected readonly semesterName = semesterName;
  protected readonly semesterRange = semesterRange;
  protected readonly help = statusHelp;
  /** Hours as "52 h 45". */
  protected readonly minutes = (hours: number) => minutesText(Math.round(hours * 60));
  protected readonly monthReasons = MONTH_REASONS;
  protected readonly steps = ['Vous vérifiez', 'La direction approuve', 'Payé en fin de semestre'];
  protected readonly kindTabs: { id: KindFilter; label: string }[] = [
    { id: 'all', label: 'Tout' },
    { id: 'cours', label: 'Cours' },
    { id: 'surv', label: 'Surveillances' },
    { id: 'stage', label: 'Stages' },
  ];

  protected readonly view = signal<View>(
    inject(ActivatedRoute).snapshot.queryParamMap.get('vue') === 'historique' ? 'history' : 'month',
  );
  /** The month shown: the one in the address ("?mois=2026-11", from a notification), else this month. */
  protected readonly month = signal(
    inject(ActivatedRoute).snapshot.queryParamMap.get('mois') ??
      monthKey(new Date().getFullYear(), new Date().getMonth() + 1),
  );
  protected readonly months = computed(() => semesterMonths(this.month()));
  protected readonly statement = signal<Statement | null>(null);
  /** His months, newest first, with their figures, approvals and payment. */
  protected readonly history = signal<StatementSummary[] | null>(null);
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  // ---- Par mois: the lines, their filters and the teacher's flags ----
  protected readonly kind = signal<KindFilter>('all');
  protected readonly query = signal('');
  protected readonly classCode = signal('all');
  protected readonly presence = signal('all');
  protected readonly onlyFlagged = signal(false);
  protected readonly flags = signal<Record<string, Flag>>({});
  protected readonly issues = signal<Flag[]>([]);
  protected readonly flagging = signal<Flagging | null>(null);
  protected readonly commentOpen = signal(false);
  protected comment = '';

  protected readonly rows = computed(() => {
    const s = this.statement();
    return s ? workRows(s) : [];
  });
  protected readonly classes = computed(() =>
    [
      ...new Set(
        this.rows()
          .map((r) => r.classCode)
          .filter((c): c is string => !!c),
      ),
    ].sort(),
  );
  protected readonly counts = computed(() => {
    const counts: Record<KindFilter, number> = { all: 0, cours: 0, surv: 0, stage: 0 };
    for (const r of this.rows()) {
      counts.all++;
      counts[r.kind]++;
    }
    return counts;
  });
  protected readonly shown = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.rows().filter(
      (r) =>
        (this.kind() === 'all' || r.kind === this.kind()) &&
        (!q || `${r.title} ${r.sub}`.toLowerCase().includes(q)) &&
        (this.classCode() === 'all' || r.classCode === this.classCode()) &&
        (this.presence() === 'all' || r.presence === this.presence()) &&
        (!this.onlyFlagged() || this.isFlagged(r)),
    );
  });
  protected readonly weeks = computed(() => weeksOf(this.shown()));
  protected readonly filtered = computed(
    () =>
      this.kind() !== 'all' ||
      !!this.query().trim() ||
      this.classCode() !== 'all' ||
      this.presence() !== 'all' ||
      this.onlyFlagged(),
  );
  protected readonly flagCount = computed(() => Object.keys(this.flags()).length);
  protected readonly answerCount = computed(() => this.flagCount() + this.issues().length);

  /** The month waits for the teacher's answer: open, and already started. */
  protected readonly started = computed(() => monthStarted(this.month()));
  protected readonly open = computed(() => this.statement()?.status === 'OPEN' && this.started());
  protected readonly step = computed(() => stepOf(this.statement()?.status ?? 'OPEN'));
  /** The chosen month's row of the history (its payment). */
  protected readonly summary = computed(() => this.stateOf(this.month()));
  protected readonly works = computed(() => {
    const s = this.statement();
    if (!s) {
      return '';
    }
    const parts = [
      s.plannedInvigilations > 0
        ? `${s.plannedInvigilations} surveillance${s.plannedInvigilations > 1 ? 's' : ''}`
        : '',
      s.supervision.count > 0 ? `${s.supervision.count} PFE` : '',
      s.juryMember.count + s.juryPresident.count + s.reporter.count > 0
        ? `${s.juryMember.count + s.juryPresident.count + s.reporter.count} jury`
        : '',
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(' · ') : 'Aucune ce mois-ci';
  });

  // ---- Historique ----
  protected readonly historyQuery = signal('');
  protected readonly historySemester = signal('all');
  protected readonly historyPayment = signal('all');
  protected readonly historyState = signal<'all' | StatementSummary['status']>('all');
  protected readonly closed = signal<Record<string, boolean>>({});
  protected readonly batch = signal<{ name: string; keys: string[]; chosen: Record<string, boolean> } | null>(null);
  /** What a semester's last batch validated ("Novembre et octobre validés…"), by semester name. */
  protected readonly done = signal<Record<string, string>>({});

  protected readonly semesters = computed(() => bySemester(this.history() ?? []));
  protected readonly paidTotal = computed(() => (this.history() ?? []).reduce((sum, m) => sum + m.paidAmount, 0));
  protected readonly toPayTotal = computed(() =>
    (this.history() ?? [])
      .filter((m) => m.payment === 'IN_SHEET' || (m.status === 'APPROVED' && m.payment === null))
      .reduce((sum, m) => sum + m.totalAmount, 0),
  );
  protected readonly toCheck = computed(() =>
    (this.history() ?? []).filter((m) => m.status === 'OPEN' || m.status === 'CLAIMED'),
  );
  protected readonly stateChips = computed(() => {
    const all = this.history() ?? [];
    return (['all', 'OPEN', 'CLAIMED', 'TEACHER_APPROVED', 'APPROVED'] as const).map((id) => ({
      id,
      label: id === 'all' ? 'Tous' : STATE[id].label,
      tone: id === 'all' ? 'all' : STATE[id].tone,
      count: id === 'all' ? all.length : all.filter((m) => m.status === id).length,
    }));
  });
  protected readonly shownSemesters = computed(() => {
    const q = this.historyQuery().trim().toLowerCase();
    return this.semesters()
      .filter((s) => this.historySemester() === 'all' || s.name === this.historySemester())
      .map((s) => ({
        ...s,
        months: s.months.filter(
          (m) =>
            (!q || monthName(monthKey(m.year, m.month)).toLowerCase().includes(q)) &&
            (this.historyState() === 'all' || m.status === this.historyState()) &&
            this.paymentMatches(m),
        ),
      }))
      .filter((s) => s.months.length > 0);
  });
  protected readonly shownMonths = computed(() => this.shownSemesters().reduce((n, s) => n + s.months.length, 0));
  protected readonly historyFiltered = computed(
    () =>
      !!this.historyQuery().trim() ||
      this.historySemester() !== 'all' ||
      this.historyPayment() !== 'all' ||
      this.historyState() !== 'all',
  );

  constructor() {
    this.loadHistory();
    this.load();
    // The direction approving, correcting or sending a month back arrives as a notification.
    inject(LiveService)
      .notifications.pipe(takeUntilDestroyed())
      .subscribe((n) => {
        if (n.targetType === 'TeacherStatement') {
          this.loadHistory();
          this.load();
        }
      });
  }

  // ---- Navigation ----

  protected show(view: View): void {
    this.view.set(view);
    this.keepInAddress();
  }

  protected choose(month: string): void {
    this.month.set(month);
    this.notice.set(null);
    this.error.set(null);
    this.keepInAddress();
    this.load();
  }

  /** The same month of the previous or next semester. */
  protected stepSemester(by: number): void {
    this.choose(shiftMonth(this.month(), 6 * by));
  }

  protected openMonth(m: StatementSummary): void {
    this.view.set('month');
    this.choose(monthKey(m.year, m.month));
  }

  protected isCurrent(month: string): boolean {
    return month === monthKey(new Date().getFullYear(), new Date().getMonth() + 1);
  }

  protected isFuture(month: string): boolean {
    return !monthStarted(month);
  }

  protected stateOf(month: string): StatementSummary | undefined {
    return (this.history() ?? []).find((s) => monthKey(s.year, s.month) === month);
  }

  /** The colour of a month's dot: its state's, or grey for a month to come or without work. */
  protected dotOf(month: string): string {
    const status = this.stateOf(month)?.status;
    return this.isFuture(month) || !status ? 'muted' : STATE[status].tone;
  }

  /** "Septembre 2026, approuvé": what a month pill says to a screen reader. */
  protected pillLabel(month: string): string {
    const status = this.stateOf(month)?.status;
    const name = monthName(month);
    return this.isFuture(month) ? `${name}, à venir` : status ? `${name}, ${STATE[status].label.toLowerCase()}` : name;
  }

  /** The semester's months still to validate, named, with their total. */
  protected openText(months: StatementSummary[]): string {
    const list = this.toValidate(months);
    const total = list.reduce((sum, m) => sum + m.totalAmount, 0);
    const names = list.map((m) => monthName(this.keyOf(m)).split(' ')[0]).join(', ');
    return `${names} · ${total.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} TND`;
  }

  protected paidText(total: number, paid: number): string {
    if (paid <= 0) {
      return 'Rien de payé pour l’instant';
    }
    return total > 0 && paid >= total
      ? 'Payé en entier'
      : `${paid.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} TND payés`;
  }

  protected keyOf(m: StatementSummary): string {
    return monthKey(m.year, m.month);
  }

  protected shortMonth(key: string): string {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'short' });
  }

  protected dayOf(row: WorkRow): { weekday: string; day: number } {
    const [y, m, d] = row.date.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return { weekday: date.toLocaleDateString('fr-FR', { weekday: 'short' }), day: d };
  }

  // ---- Par mois: filters and flags ----

  protected clearFilters(): void {
    this.kind.set('all');
    this.query.set('');
    this.classCode.set('all');
    this.presence.set('all');
    this.onlyFlagged.set(false);
  }

  protected isFlagged(row: WorkRow): boolean {
    return row.key in this.flags();
  }

  protected flagOf(row: WorkRow): Flag | null {
    return this.flags()[row.key] ?? null;
  }

  protected reasonsOf(flagging: Flagging): string[] {
    if (!flagging.key) {
      return this.monthReasons;
    }
    return LINE_REASONS[this.rows().find((r) => r.key === flagging.key)?.kind ?? 'cours'];
  }

  protected flaggedRow(flagging: Flagging): WorkRow | null {
    return flagging.key ? (this.rows().find((r) => r.key === flagging.key) ?? null) : null;
  }

  /** Opens the dialog for a line (or, without one, for a problem on the month). */
  protected startFlag(row: WorkRow | null): void {
    const flag = row ? this.flags()[row.key] : null;
    this.flagging.set({ key: row?.key ?? null, reason: flag?.reason ?? null, comment: flag?.comment ?? '' });
  }

  protected setReason(reason: string): void {
    const f = this.flagging();
    if (f) {
      this.flagging.set({ ...f, reason: f.reason === reason ? null : reason });
    }
  }

  protected setFlagComment(comment: string): void {
    const f = this.flagging();
    if (f) {
      this.flagging.set({ ...f, comment });
    }
  }

  protected saveFlag(): void {
    const f = this.flagging();
    if (!f || !f.comment.trim()) {
      return;
    }
    const flag: Flag = { reason: f.reason, comment: f.comment.trim() };
    if (f.key) {
      this.flags.set({ ...this.flags(), [f.key]: flag });
    } else {
      this.issues.set([...this.issues(), flag]);
    }
    this.flagging.set(null);
  }

  protected removeFlag(row: WorkRow): void {
    const next = { ...this.flags() };
    delete next[row.key];
    this.flags.set(next);
  }

  protected removeIssue(index: number): void {
    this.issues.set(this.issues().filter((_, i) => i !== index));
  }

  // ---- The teacher's answer ----

  /** Valider le mois: everything is right. */
  protected approve(): void {
    this.send(
      `/teacher/statements/${this.month()}/approve`,
      { comment: this.comment },
      `${this.title()} validé. La direction va l'approuver.`,
    );
  }

  /** Retire sa validation, tant que la direction n'a pas approuvé le mois. */
  protected withdraw(): void {
    this.send(
      `/teacher/statements/${this.month()}/withdraw`,
      {},
      'Validation retirée : vous pouvez vérifier et répondre à nouveau.',
    );
  }

  /** Envoie les lignes signalées et les problèmes sur le mois. */
  protected claim(): void {
    this.send(
      `/teacher/statements/${this.month()}/claim`,
      claimRequest(this.flags(), this.issues(), this.comment, this.rows()),
      "Réclamation envoyée. L'administration corrige et vous renverra le mois.",
    );
  }

  protected title(): string {
    const name = monthName(this.month());
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  // ---- Historique ----

  protected toggleSemester(name: string): void {
    this.closed.set({ ...this.closed(), [name]: !this.closed()[name] });
  }

  /** The months of a semester the teacher can still validate: open, started, nothing flagged. */
  protected toValidate(months: StatementSummary[]): StatementSummary[] {
    return months.filter((m) => m.status === 'OPEN' && m.claims === 0 && monthStarted(this.keyOf(m)));
  }

  protected semesterStatus(name: string, months: StatementSummary[]): { label: string; tone: string } {
    const current = semesterName(monthKey(new Date().getFullYear(), new Date().getMonth() + 1));
    if (name === current) {
      return { label: 'En cours', tone: 'info' };
    }
    const paid = months
      .map((m) => m.paidAt)
      .filter((d): d is string => !!d)
      .sort();
    if (months.every((m) => m.payment === 'PAID') && paid.length > 0) {
      const day = new Date(paid[paid.length - 1]).toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      return { label: `Payé le ${day}`, tone: 'ok' };
    }
    return { label: 'Terminé', tone: 'muted' };
  }

  protected paidShare(total: number, paid: number): string {
    return `${total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0}%`;
  }

  protected clearHistoryFilters(): void {
    this.historyQuery.set('');
    this.historySemester.set('all');
    this.historyPayment.set('all');
    this.historyState.set('all');
  }

  protected openBatch(name: string, months: StatementSummary[]): void {
    const keys = this.toValidate(months).map((m) => this.keyOf(m));
    this.batch.set({ name, keys, chosen: Object.fromEntries(keys.map((k) => [k, true])) });
  }

  protected toggleBatch(key: string): void {
    const b = this.batch();
    if (b) {
      this.batch.set({ ...b, chosen: { ...b.chosen, [key]: !b.chosen[key] } });
    }
  }

  protected batchChosen(): string[] {
    const b = this.batch();
    return b ? b.keys.filter((k) => b.chosen[k]) : [];
  }

  protected batchTotal(): number {
    return this.batchChosen().reduce((sum, k) => sum + (this.stateOf(k)?.totalAmount ?? 0), 0);
  }

  /** Validates the chosen months one after the other; stops at the first refusal and says which. */
  protected confirmBatch(): void {
    const months = this.batchChosen();
    if (months.length === 0) {
      return;
    }
    this.sending.set(true);
    const next = (i: number): void => {
      if (i >= months.length) {
        const name = this.batch()?.name ?? '';
        const names = months.map((k) => monthName(k).split(' ')[0]);
        const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}` : names[0];
        const text = `${list.charAt(0).toUpperCase()}${list.slice(1)} ${
          names.length > 1 ? 'validés. Ils attendent' : 'validé. Il attend'
        } maintenant la direction.`;
        this.sending.set(false);
        this.batch.set(null);
        this.done.set({ ...this.done(), [name]: text });
        this.loadHistory();
        this.load();
        return;
      }
      this.api.post<Statement>(`/teacher/statements/${months[i]}/approve`, {}).subscribe({
        next: () => next(i + 1),
        error: (e) => {
          this.sending.set(false);
          this.batch.set(null);
          this.error.set(`${monthName(months[i])} : ${errorMessage(e)}`);
          this.loadHistory();
        },
      });
    };
    next(0);
  }

  private paymentMatches(m: StatementSummary): boolean {
    switch (this.historyPayment()) {
      case 'paid':
        return m.payment === 'PAID';
      case 'toPay':
        return m.payment === 'IN_SHEET' || (m.status === 'APPROVED' && m.payment === null);
      case 'none':
        return m.status !== 'APPROVED';
      default:
        return true;
    }
  }

  // ---- Loading ----

  private send(path: string, body: object, done: string): void {
    this.sending.set(true);
    this.api.post<Statement>(path, body).subscribe({
      next: (s) => {
        this.sending.set(false);
        this.error.set(null);
        this.notice.set(done);
        this.flags.set({});
        this.issues.set([]);
        this.commentOpen.set(false);
        this.statement.set(s);
        this.loadHistory();
      },
      error: (e) => {
        this.sending.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  private keepInAddress(): void {
    void this.router.navigate([], {
      queryParams: { mois: this.month(), vue: this.view() === 'history' ? 'historique' : null },
      replaceUrl: true,
    });
  }

  private load(): void {
    this.statement.set(null);
    this.flags.set({});
    this.issues.set([]);
    this.flagging.set(null);
    this.api.get<Statement>(`/teacher/statements/${this.month()}`).subscribe({
      next: (s) => {
        this.statement.set(s);
        this.comment = s.status === 'OPEN' ? '' : (s.teacherComment ?? '');
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadHistory(): void {
    this.api.get<StatementSummary[]>('/teacher/statements').subscribe({
      next: (list) => this.history.set(list),
      error: (e) => {
        this.history.set([]);
        this.error.set(errorMessage(e));
      },
    });
  }
}
