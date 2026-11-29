import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import {
  ApiService,
  LiveService,
  STATEMENT_STATUS,
  StatementSummary,
  errorMessage,
  monthKey,
  monthName,
  monthsBetween,
  shiftMonth,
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
import { CurrentYearService } from '../../core/current-year.service';

/**
 * États de réalisation: every teacher with what his month is worth and who approved it. The calendar button of a
 * teacher picks a month and opens its état (sessions, invigilations, internships, comments, approvals).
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
  private readonly year = inject(CurrentYearService);

  protected readonly statuses = STATEMENT_STATUS;
  protected readonly monthName = monthName;

  /** The month shown in the list (its figures and approvals); the current month at first. */
  protected readonly month = signal(monthKey(new Date().getFullYear(), new Date().getMonth() + 1));
  protected readonly rows = signal<StatementSummary[] | null>(null);
  protected readonly error = signal<string | null>(null);
  /** The teacher whose calendar is open. */
  protected readonly picking = signal<StatementSummary | null>(null);

  /** The months of the academic year chosen in the top bar. */
  protected readonly months = computed(() => {
    const y = this.year.year();
    return y ? monthsBetween(y.startDate, y.endDate) : [];
  });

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
    this.year.load();
    this.load();
    // A teacher validating or claiming his month shows at once.
    inject(LiveService)
      .work.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((work) => {
        if (work.kind === 'TeacherStatement') {
          this.load();
        }
      });
  }

  protected step(by: number): void {
    this.month.set(shiftMonth(this.month(), by));
    this.load();
  }

  protected link(r: StatementSummary): string[] {
    return ['/honoraires/etats', r.teacherId, this.month()];
  }

  protected open(teacherId: string, month: string): void {
    this.picking.set(null);
    void this.router.navigate(['/honoraires/etats', teacherId, month]);
  }

  protected rowActions(r: StatementSummary): RowAction[] {
    return [{ kind: 'view', label: `Voir ${monthName(this.month())}`, link: this.link(r) }];
  }

  protected shortMonth(key: string): string {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'short' });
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
