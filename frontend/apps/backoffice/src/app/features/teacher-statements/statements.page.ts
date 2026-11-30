import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  ApiService,
  LiveService,
  STATEMENT_STATUS,
  StatementSummary,
  errorMessage,
  monthKey,
  monthName,
  paymentOf,
  semesterMonths,
  semesterName,
  shiftMonth,
  shortMonthName,
} from '@edu/core';
import {
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  ModalComponent,
  RecordActionsDirective,
  RecordCard,
  RecordViewsComponent,
  RowAction,
  RowActionsComponent,
  applyFilters,
} from '@edu/ui';

/**
 * États de réalisation: every teacher with what his month is worth and who approved it, month by month inside a pay
 * semester (September to February, March to August). The calendar button of a teacher picks a month of the semester
 * and opens its état (sessions, invigilations, internships, comments, approvals).
 */
@Component({
  selector: 'edu-statements-page',
  imports: [
    DecimalPipe,
    NgTemplateOutlet,
    RouterLink,
    FilterBarComponent,
    IconComponent,
    ModalComponent,
    RecordActionsDirective,
    RecordViewsComponent,
    RowActionsComponent,
  ],
  templateUrl: './statements.page.html',
})
export class StatementsPage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  protected readonly statuses = STATEMENT_STATUS;
  protected readonly monthName = monthName;
  protected readonly semesterName = semesterName;
  protected readonly shortMonth = shortMonthName;
  protected readonly payment = paymentOf;

  /** The month shown in the list (its figures and approvals): the one in the address ("?mois="), else this month. */
  protected readonly month = signal(
    inject(ActivatedRoute).snapshot.queryParamMap.get('mois') ??
      monthKey(new Date().getFullYear(), new Date().getMonth() + 1),
  );
  protected readonly rows = signal<StatementSummary[] | null>(null);
  protected readonly error = signal<string | null>(null);
  /** The teacher whose calendar is open, and his months (their state and payment). */
  protected readonly picking = signal<StatementSummary | null>(null);
  protected readonly pickedMonths = signal<StatementSummary[]>([]);

  /** The six months of the semester shown: paid together at its end. */
  protected readonly months = computed(() => semesterMonths(this.month()));

  protected readonly fields: FilterField[] = [
    { key: 'teacherName', label: 'Enseignant' },
    { key: 'gradeLabel', label: 'Grade' },
    {
      key: 'status',
      label: 'État',
      type: 'select',
      options: Object.entries(STATEMENT_STATUS).map(([value, s]) => ({ value, label: s.label })),
    },
  ];
  protected readonly filters = signal<FilterValues>({});
  protected readonly shown = computed(() => applyFilters(this.rows() ?? [], this.fields, this.filters()));
  protected readonly waiting = computed(
    () => (this.rows() ?? []).filter((r) => r.status === 'TEACHER_APPROVED').length,
  );
  protected readonly claimed = computed(() => (this.rows() ?? []).filter((r) => r.status === 'CLAIMED').length);
  protected readonly total = computed(() => (this.rows() ?? []).reduce((sum, r) => sum + r.totalAmount, 0));

  protected readonly card = (r: StatementSummary): RecordCard => ({
    title: r.teacherName,
    subtitle: [r.gradeLabel, r.permanent ? 'Permanent' : 'Vacataire'].filter(Boolean).join(' · '),
    measure: { value: r.totalAmount, text: `${r.totalAmount.toFixed(3)} DT` },
    facts: [
      ['Séances', r.plannedSessions],
      ['État', STATEMENT_STATUS[r.status].label],
    ],
  });

  constructor() {
    this.load();
    // A teacher validating or claiming his month shows at once.
    inject(LiveService)
      .work.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((work) => {
        if (work.kind === 'TeacherStatement' || work.kind === 'TeacherStatementRead') {
          this.load();
        }
      });
  }

  /** The same month of the previous or next semester. */
  protected stepSemester(by: number): void {
    this.choose(shiftMonth(this.month(), 6 * by));
  }

  protected choose(month: string): void {
    this.month.set(month);
    // Kept in the address, so coming back from a teacher's month shows the same month.
    void this.router.navigate([], { queryParams: { mois: month }, replaceUrl: true });
    this.load();
  }

  protected link(r: StatementSummary): string[] {
    return ['/honoraires/etats', r.teacherId, this.month()];
  }

  /** Opens a teacher's calendar with the state of each of his months. */
  protected pick(r: StatementSummary): void {
    this.picking.set(r);
    this.pickedMonths.set([]);
    this.api.get<StatementSummary[]>(`/finances/statements/${r.teacherId}`).subscribe({
      next: (months) => this.pickedMonths.set(months),
    });
  }

  /** A month of the open calendar, if the teacher worked in it. */
  protected pickedMonth(key: string): StatementSummary | undefined {
    return this.pickedMonths().find((m) => monthKey(m.year, m.month) === key);
  }

  /** What a calendar tile says: paid, to pay, or the month's state. */
  protected tileState(m: StatementSummary): string {
    return m.payment ? paymentOf(m).label.replace(/ le .*/, '') : STATEMENT_STATUS[m.status].short;
  }

  protected open(teacherId: string, month: string): void {
    this.picking.set(null);
    void this.router.navigate(['/honoraires/etats', teacherId, month]);
  }

  protected rowActions(r: StatementSummary): RowAction[] {
    return [{ kind: 'view', label: `Voir ${monthName(this.month())}`, link: this.link(r) }];
  }

  protected yearOf(key: string): string {
    return key.slice(0, 4);
  }

  protected isCurrent(key: string): boolean {
    return key === monthKey(new Date().getFullYear(), new Date().getMonth() + 1);
  }

  private load(): void {
    this.rows.set(null);
    this.api.get<StatementSummary[]>('/finances/statements', { month: this.month() }).subscribe({
      next: (rows) => this.rows.set(rows),
      error: (e) => {
        this.rows.set([]);
        this.error.set(errorMessage(e));
      },
    });
  }
}
