import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  AcademicPeriod,
  ApiService,
  FEE_KIND,
  FEE_STATUS,
  FeeSheet,
  FeeStatus,
  LiveService,
  SessionService,
  errorMessage,
  feeUnit,
  linesByKind,
  paidPeriod,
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
import { RecordActions } from '../../shared/record-actions.service';
import {
  inSemester,
  monthBounds,
  monthsOf,
  semesterOf,
  weekTotals,
  weeklyByTeacher,
  weeksOfMonth,
} from './teacher-fees.model';

type View = 'sheets' | 'weeks';

/** Which sheets the weekly view adds up. */
const WEEK_SCOPES: { value: FeeStatus[]; label: string }[] = [
  { value: ['PAID'], label: 'Payé' },
  { value: ['CONFIRMED'], label: 'Confirmé, à payer' },
  { value: ['PENDING', 'CONFIRMED', 'CLAIMED', 'PAID'], label: 'Tout' },
];

/**
 * Honoraires enseignants, paid once per semester: the staff generate a sheet per teacher from his grade's prices, the
 * teacher checks it in his portal (confirms, or flags wrong lines), the staff fix claims and recalculate, then pay
 * the confirmed sheets. The weekly view shows what each teacher earned week by week.
 */
@Component({
  selector: 'edu-teacher-fees-page',
  imports: [
    DatePipe,
    DecimalPipe,
    NgTemplateOutlet,
    FormsModule,
    FilterBarComponent,
    IconComponent,
    ModalComponent,
    RecordActionsDirective,
    RecordViewsComponent,
    RowActionsComponent,
  ],
  templateUrl: './teacher-fees.page.html',
})
export class TeacherFeesPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);
  private readonly act = inject(RecordActions);
  private readonly year = inject(CurrentYearService);

  protected readonly kinds = FEE_KIND;
  protected readonly statuses = FEE_STATUS;
  protected readonly weekScopes = WEEK_SCOPES;
  protected readonly linesByKind = linesByKind;
  protected readonly unit = feeUnit;

  /** The semesters of the year, each with the months it pays (September to February, March to August). */
  protected readonly periods = computed<AcademicPeriod[]>(() =>
    [...(this.year.year()?.periods ?? [])].sort((a, b) => a.orderIndex - b.orderIndex).map(paidPeriod),
  );
  private readonly chosenPeriodId = signal<string | null>(null);
  /** The semester shown: the one chosen, else the one running today. */
  protected readonly period = computed<AcademicPeriod | null>(
    () =>
      this.periods().find((p) => p.id === this.chosenPeriodId()) ??
      semesterOf(this.periods(), new Date().toISOString().slice(0, 10)),
  );
  protected readonly view = signal<View>('sheets');
  protected readonly weekScope = signal<FeeStatus[]>(['PAID']);
  private readonly chosenMonth = signal<string | null>(null);
  private readonly sheets = signal<FeeSheet[] | null>(null);
  protected readonly opened = signal<FeeSheet | null>(null);
  protected readonly generating = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly fields: FilterField[] = [
    { key: 'teacherName', label: 'Enseignant' },
    { key: 'gradeLabel', label: 'Grade' },
    {
      key: 'status',
      label: 'État',
      type: 'select',
      options: Object.entries(FEE_STATUS).map(([value, s]) => ({ value, label: s.label })),
    },
  ];
  protected readonly filters = signal<FilterValues>({});

  /** The sheets of the chosen semester. */
  protected readonly ofSemester = computed(() => {
    const period = this.period();
    return period ? (this.sheets() ?? []).filter((s) => inSemester(s, period)) : [];
  });
  protected readonly shown = computed(() => applyFilters(this.ofSemester(), this.fields, this.filters()));
  protected readonly totals = computed(() => {
    const live = this.ofSemester();
    const sum = (status: FeeStatus) => live.filter((s) => s.status === status).reduce((t, s) => t + s.totalAmount, 0);
    return {
      paid: sum('PAID'),
      confirmed: sum('CONFIRMED'),
      waiting: live.filter((s) => s.status === 'PENDING').length,
      claims: live.filter((s) => s.status === 'CLAIMED').length,
    };
  });

  protected readonly months = computed(() => {
    const period = this.period();
    return period ? monthsOf(period) : [];
  });
  /** The month of the weekly view: the one chosen, else the current month if in the semester, else the first. */
  protected readonly month = computed(() => {
    const months = this.months();
    const today = new Date().toISOString().slice(0, 7);
    const chosen = this.chosenMonth();
    return chosen && months.includes(chosen) ? chosen : months.includes(today) ? today : (months[0] ?? today);
  });
  protected readonly weeks = computed(() => weeksOfMonth(this.month()));
  /** "nov." after each week's days in the weekly table. */
  protected readonly monthShort = computed(() => {
    const [year, month] = this.month().split('-').map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString('fr-FR', { month: 'short' });
  });
  protected readonly weekRows = computed(() => weeklyByTeacher(this.ofSemester(), this.weeks(), this.weekScope()));
  protected readonly weekSums = computed(() => weekTotals(this.weekRows(), this.weeks().length));
  protected readonly weekGrandTotal = computed(() => this.weekSums().reduce((a, b) => a + b, 0));

  protected readonly card = (s: FeeSheet): RecordCard => ({
    title: s.teacherName ?? '—',
    subtitle: [s.gradeLabel, this.typeLabel(s)].filter(Boolean).join(' · '),
    measure: { value: s.totalAmount, text: `${s.totalAmount.toFixed(3)} TND` },
    facts: [
      ['Heures', s.totalHours],
      ['État', FEE_STATUS[s.status].label],
    ],
  });

  constructor() {
    this.year.load();
    this.load();
    // A teacher's answer (confirmed or claimed) shows at once.
    inject(LiveService)
      .work.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((work) => {
        if (work.kind === 'TeacherPayment') {
          this.load();
        }
      });
  }

  protected choosePeriod(id: string): void {
    this.chosenPeriodId.set(id);
    this.chosenMonth.set(null);
  }

  protected chooseMonth(month: string): void {
    this.chosenMonth.set(month);
  }

  protected loading(): boolean {
    return this.sheets() === null;
  }

  protected typeLabel(s: FeeSheet): string {
    return s.permanent === null ? '' : s.permanent ? 'Permanent' : 'Vacataire';
  }

  protected claimCount(s: FeeSheet): number {
    return s.lines.filter((l) => l.claimComment).length;
  }

  protected isScope(scope: FeeStatus[]): boolean {
    return scope.join() === this.weekScope().join();
  }

  protected monthLabel(month: string): string {
    return new Date(monthBounds(month).from + 'T00:00:00').toLocaleDateString('fr-FR', { month: 'long' });
  }

  /** Whether the semester is over (fees are generated at its end). */
  protected periodOver(): boolean {
    const period = this.period();
    return !!period && period.endDate < new Date().toISOString().slice(0, 10);
  }

  /** Générer les honoraires du semestre: a sheet per teacher with unpaid work, sent to him to check. */
  protected generate(): void {
    const period = this.period();
    if (!period) {
      return;
    }
    this.generating.set(true);
    this.api.post<FeeSheet[]>('/finances/teacher-payments/generate', { academicPeriodId: period.id }).subscribe({
      next: (created) => {
        this.generating.set(false);
        this.error.set(null);
        this.notice.set(
          created.length === 0
            ? 'Aucun nouveau travail à payer pour ce semestre.'
            : `${created.length} fiche${created.length > 1 ? 's' : ''} envoyée${created.length > 1 ? 's' : ''} aux enseignants pour vérification.`,
        );
        this.load();
      },
      error: (e) => {
        this.generating.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  protected sheetActions(s: FeeSheet): (RowAction | null)[] {
    const ref = { type: 'TeacherPayment', id: s.id, what: `les honoraires de ${s.teacherName ?? 'cet enseignant'}` };
    const done = () => this.load();
    const post = (action: string) => () => this.api.post(`/finances/teacher-payments/${s.id}/${action}`, {});
    const open = s.status !== 'PAID' && s.status !== 'CANCELLED';
    return [
      { kind: 'view', label: 'Voir le détail', run: () => this.opened.set(s) },
      this.session.canRunAction('Payer')
        ? this.act.call(ref, 'pay', post('pay'), done, {
            confirm: `Marquer comme payé : ${s.teacherName}, ${s.totalAmount.toFixed(3)} TND ?`,
            off:
              s.status === 'CONFIRMED' ? null : open ? "l'enseignant n'a pas encore confirmé" : 'déjà payée ou annulée',
          })
        : null,
      this.act.call(ref, 'move', post('recalculate'), done, {
        label: 'Recalculer',
        confirm: `Recalculer ${ref.what} ? La fiche est remplacée par une nouvelle, renvoyée à l'enseignant.`,
        off: open ? null : 'déjà payée ou annulée',
      }),
      this.session.canRunAction('Annuler paiements')
        ? this.act.call(ref, 'undo', post('cancel'), done, {
            label: 'Annuler la fiche',
            confirm: `Annuler ${ref.what} ? Le travail pourra être payé à nouveau.`,
            off: s.status === 'CANCELLED' ? 'déjà annulée' : null,
          })
        : null,
      this.act.remove(ref, done, s.status === 'CANCELLED' ? null : 'annulez-la d’abord'),
    ];
  }

  private load(): void {
    this.api.get<FeeSheet[]>('/finances/teacher-payments').subscribe({
      next: (list) => this.sheets.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
