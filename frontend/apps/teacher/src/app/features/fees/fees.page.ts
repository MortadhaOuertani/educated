import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  ApiService,
  FEE_KIND,
  FeeSheet,
  LiveService,
  Statement,
  StatementSummary,
  errorMessage,
  minutesText,
  monthKey,
  monthName,
  monthStarted,
  paidPeriod,
  semesterMonths,
  semesterName,
  shiftMonth,
  bySemester,
  semesterRange,
} from '@edu/core';
import { IconComponent } from '@edu/ui';
import { MyFees, PayGroup, TeacherPeriod, groupsOf, monthState, payRule, sheetToCheck } from './fees.model';

/**
 * Mes honoraires: the teacher's months of a semester (September to February, March to August) with what each is
 * worth, whether he validated it and the direction approved it, and its payment; the chosen month's work by kind,
 * each line with its amount or why it is not paid apart (a permanent teacher's day hours included in his charge).
 * Past semesters stay, as history.
 */
@Component({
  selector: 'edu-fees-page',
  imports: [DatePipe, DecimalPipe, RouterLink, IconComponent],
  templateUrl: './fees.page.html',
})
export class FeesPage {
  private readonly api = inject(ApiService);

  protected readonly monthName = monthName;
  protected readonly semesterName = semesterName;
  protected readonly semesterRange = semesterRange;

  private readonly current = semesterMonths(monthKey(new Date().getFullYear(), new Date().getMonth() + 1))[0];
  protected readonly currentName = semesterName(this.current);
  /** The semester shown, by its first month ("2026-09"). */
  protected readonly semester = signal(this.current);
  protected readonly months = computed(() => semesterMonths(this.semester()));
  protected readonly isCurrent = computed(() => this.semester() === this.current);
  protected readonly isPast = computed(() => this.semester() < this.current);

  protected readonly periods = signal<TeacherPeriod[]>([]);
  protected readonly history = signal<StatementSummary[] | null>(null);
  protected readonly fees = signal<MyFees | null>(null);
  protected readonly permanent = signal<boolean | null>(null);
  protected readonly month = signal<string | null>(null);
  protected readonly statement = signal<Statement | null>(null);
  protected readonly open = signal<Record<string, boolean>>({ day: true });
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  /** The academic semester paid with these months, if it is one of this year's. */
  protected readonly period = computed(
    () => this.periods().find((p) => p.startDate.slice(0, 7) === this.semester()) ?? null,
  );
  protected readonly ofSemester = computed(() =>
    (this.history() ?? []).filter((m) => this.months().includes(monthKey(m.year, m.month))),
  );
  protected readonly total = computed(() => this.ofSemester().reduce((sum, m) => sum + m.totalAmount, 0));
  protected readonly paid = computed(() => this.ofSemester().reduce((sum, m) => sum + m.paidAmount, 0));
  protected readonly paidHours = computed(() =>
    (this.fees()?.work ?? []).filter((l) => FEE_KIND[l.kind].unit === 'h').reduce((sum, l) => sum + l.quantity, 0),
  );
  protected readonly worked = computed(() =>
    this.ofSemester().filter((m) => m.plannedSessions > 0 || m.totalAmount > 0),
  );
  protected readonly approvedCount = computed(() => this.worked().filter((m) => m.status === 'APPROVED').length);
  protected readonly sheets = computed(() =>
    (this.fees()?.sheets ?? []).filter((s) => s.academicPeriodId === this.period()?.id && s.status !== 'CANCELLED'),
  );
  protected readonly toCheck = computed(() => {
    const id = this.period()?.id;
    return id ? sheetToCheck(this.fees()?.sheets ?? [], id) : null;
  });
  /** The semester's payment: paid, a sheet ready to pay, or at the end of the semester. */
  protected readonly payState = computed(() => {
    const paidSheet = this.sheets().find((s) => s.status === 'PAID');
    if (paidSheet) {
      return {
        label: 'Payée',
        tone: 'ok',
        hint: paidSheet.paidAt ? `Le ${new Date(paidSheet.paidAt).toLocaleDateString('fr-FR')}` : '',
      };
    }
    if (this.sheets().some((s) => s.status === 'CONFIRMED')) {
      return { label: 'Fiche prête', tone: 'info', hint: 'Paiement en cours' };
    }
    if (this.isPast()) {
      return { label: 'Pas de fiche', tone: 'muted', hint: 'Aucun mois approuvé à payer' };
    }
    const last = this.months()[5];
    const end = new Date(Number(last.slice(0, 4)), Number(last.slice(5)), 0);
    return {
      label: 'En fin de semestre',
      tone: 'info',
      hint: `Après le ${end.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}, mois approuvés`,
    };
  });

  protected readonly cards = computed(() =>
    this.months().map((key) => {
      const summary = (this.history() ?? []).find((m) => monthKey(m.year, m.month) === key);
      const future = !monthStarted(key);
      return { key, summary, future, state: monthState(summary, future) };
    }),
  );
  protected readonly groups = computed<PayGroup[]>(() => {
    const s = this.statement();
    return s ? groupsOf(s) : [];
  });
  protected readonly semesters = computed(() => {
    const list = bySemester(this.history() ?? []);
    const name = semesterName(this.current);
    return list.some((s) => s.name === name) ? list : [{ name, months: [], total: 0, paid: 0 }, ...list];
  });
  protected readonly oldest = computed(() => {
    const keys = (this.history() ?? []).map((m) => monthKey(m.year, m.month)).sort();
    return keys.length > 0 ? semesterMonths(keys[0])[0] : this.current;
  });
  protected readonly rules = computed(() => payRule(this.permanent() ?? false, this.statement()?.chargeHours ?? null));
  protected readonly selected = computed(() => this.cards().find((c) => c.key === this.month()) ?? null);

  constructor() {
    this.api.get<TeacherPeriod[]>('/teacher/periods').subscribe({
      next: (periods) => {
        // Each semester with the months it pays: September to February, March to August.
        this.periods.set([...periods].sort((a, b) => a.orderIndex - b.orderIndex).map(paidPeriod));
        this.loadFees();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<{ employmentType: string }>('/teacher/profile').subscribe({
      next: (profile) => this.permanent.set(profile.employmentType === 'PERMANENT'),
    });
    this.loadHistory();
    // A month approved or a sheet paid arrives as a notification.
    inject(LiveService)
      .notifications.pipe(takeUntilDestroyed())
      .subscribe((n) => {
        if (n.targetType === 'TeacherPayment' || n.targetType === 'TeacherStatement') {
          this.loadHistory();
          this.loadFees();
        }
      });
  }

  protected step(by: number): void {
    this.showSemester(shiftMonth(this.semester(), 6 * by));
  }

  protected showSemester(first: string): void {
    this.semester.set(first);
    this.month.set(null);
    this.pickDefault();
    this.loadFees();
  }

  protected toCurrent(): void {
    this.showSemester(this.current);
  }

  protected showSemesterOf(name: string): void {
    const month = this.semesters().find((s) => s.name === name)?.months[0];
    this.showSemester(month ? semesterMonths(monthKey(month.year, month.month))[0] : this.current);
  }

  protected pick(key: string): void {
    this.month.set(key);
    this.statement.set(null);
    this.api.get<Statement>(`/teacher/statements/${key}`).subscribe({
      next: (s) => this.statement.set(s),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  /** "24 h · PFE": a month card's hours, and whether it holds internship work. */
  protected cardHours(m: StatementSummary): string {
    const hours = m.countedHours > 0 ? minutesText(Math.round(m.countedHours * 60)) : 'Aucune heure';
    return m.pfeStudents > 0 || m.juries > 0 ? `${hours} · PFE` : hours;
  }

  /** The day the semester's months were last paid, if they were. */
  protected paidOn(): string | null {
    const days = this.ofSemester()
      .map((m) => m.paidAt)
      .filter((d): d is string => !!d)
      .sort();
    return days.length > 0
      ? new Date(days[days.length - 1]).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
      : null;
  }

  protected toggle(id: string): void {
    this.open.set({ ...this.open(), [id]: !this.open()[id] });
  }

  protected share(amount: number): string {
    const total = this.statement()?.totalAmount ?? 0;
    return `${total > 0 ? Math.max(2, Math.round((amount / total) * 100)) : 0}%`;
  }

  protected monthLabel(key: string): string {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long' });
  }

  protected dateOf(iso: string): string {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }

  /** What the chosen month means for the teacher, in one sentence. */
  protected hint(): string {
    const card = this.selected();
    const s = card?.summary;
    if (!card || card.future) {
      return 'Ce mois n’a pas encore commencé.';
    }
    if (!s) {
      return 'Pas de cours ni de surveillance ce mois-ci.';
    }
    if (s.payment === 'PAID') {
      return `Payé${s.paidAt ? ' le ' + new Date(s.paidAt).toLocaleDateString('fr-FR') : ''}, avec la fiche du semestre.`;
    }
    if (s.payment === 'IN_SHEET') {
      return 'Approuvé. Il fait partie de votre fiche du semestre, en cours de paiement.';
    }
    switch (s.status) {
      case 'APPROVED':
        return 'Approuvé. Il sera payé en fin de semestre.';
      case 'TEACHER_APPROVED':
        return 'Vous l’avez validé. La direction doit encore l’approuver.';
      case 'CLAIMED':
        return 'Votre réclamation est chez l’administration : elle corrige puis vous renvoie le mois.';
      default:
        return 'Pas encore validé : il ne sera payé qu’une fois validé et approuvé.';
    }
  }

  /** A sheet made before the monthly approvals, still waiting for the teacher: he confirms it here. */
  protected confirm(sheet: FeeSheet): void {
    this.sending.set(true);
    this.api.post(`/teacher/fees/${sheet.id}/confirm`, {}).subscribe({
      next: () => {
        this.sending.set(false);
        this.notice.set('Merci, votre fiche est confirmée : elle sera payée.');
        this.loadFees();
      },
      error: (e) => {
        this.sending.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  /** The month opened by default: the last one worked in the semester, else its first month. */
  private pickDefault(): void {
    const worked = this.cards().filter((c) => !c.future && c.summary);
    this.pick((worked[worked.length - 1] ?? this.cards()[0]).key);
  }

  private loadHistory(): void {
    this.api.get<StatementSummary[]>('/teacher/statements').subscribe({
      next: (list) => {
        this.history.set(list);
        if (this.month() === null) {
          this.pickDefault();
        }
      },
      error: (e) => {
        this.history.set([]);
        this.error.set(errorMessage(e));
      },
    });
  }

  private loadFees(): void {
    const period = this.period();
    if (!period) {
      this.fees.set(null);
      return;
    }
    this.api.get<MyFees>('/teacher/fees', { academicPeriodId: period.id }).subscribe({
      next: (fees) => this.fees.set(fees),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
