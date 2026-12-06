import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService, SessionService, errorMessage } from '@edu/core';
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
  toastSignal,
} from '@edu/ui';
import { RecordActions } from '../../shared/record-actions.service';

interface Step {
  position?: number;
  percent: number | null;
  periodId: string | null;
  periodLabel?: string | null;
  dueMonth?: number | null;
  dueDay?: number | null;
  afterGraduation?: boolean;
  monthsAfterGraduation?: number | null;
}

/** A tranche (GET /api/finances/payment-periods): a period of the year, or months after the studies. */
export interface PaymentPeriod {
  id: string;
  recordNumber: number;
  label: string;
  afterStudies: boolean;
  startMonth: number | null;
  startDay: number | null;
  endMonth: number | null;
  endDay: number | null;
  startMonthsAfter: number | null;
  endMonthsAfter: number | null;
}

type Tab = 'modes' | 'periods';

/** In the order they are paid: the year's tranches from September, then the ones after the studies. */
export function byPayOrder(a: PaymentPeriod, b: PaymentPeriod): number {
  const rank = (p: PaymentPeriod) =>
    p.afterStudies ? 1000 + (p.startMonthsAfter ?? 0) : (((p.startMonth ?? 9) + 3) % 12) * 31 + (p.startDay ?? 1);
  return rank(a) - rank(b);
}

/** The dates of a tranche, in words. */
export function periodText(p: PaymentPeriod): string {
  if (p.afterStudies) {
    return p.startMonthsAfter === p.endMonthsAfter
      ? `Mois ${p.endMonthsAfter} après les études`
      : `Du mois ${p.startMonthsAfter} au mois ${p.endMonthsAfter} après les études`;
  }
  const day = (d: number | null, m: number | null) => `${d} ${MONTHS[(m ?? 1) - 1]}`;
  return `Du ${day(p.startDay, p.startMonth)} au ${day(p.endDay, p.endMonth)}`;
}

interface PaymentMode {
  id: string;
  recordNumber: number;
  code: string;
  label: string;
  description: string | null;
  active: boolean;
  percentThisYear: number;
  steps: Step[];
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/**
 * Modes de paiement and Tranches (Finances), one menu entry each. A tranche is a period made once (from a day to a
 * day of the year, or months after the studies); a mode gives tranches a share of the fees (100 % in all), the
 * registration fee apart. The mode is chosen when a pre-registration is accepted; the student pays any amount.
 */
@Component({
  selector: 'edu-payment-modes-page',
  imports: [
    FormsModule,
    ModalComponent,
    NgTemplateOutlet,
    FilterBarComponent,
    IconComponent,
    RecordViewsComponent,
    RecordActionsDirective,
    RowActionsComponent,
  ],
  templateUrl: './payment-modes.page.html',
})
export class PaymentModesPage {
  private readonly api = inject(ApiService);
  private readonly act = inject(RecordActions);
  protected readonly session = inject(SessionService);
  protected readonly months = MONTHS;
  protected readonly periodText = periodText;
  /** The list shown: one menu entry each (route data `tab`). */
  protected readonly tab: Tab = inject(ActivatedRoute).snapshot.data['tab'] ?? 'modes';

  protected readonly periods = signal<PaymentPeriod[]>([]);
  protected readonly editingPeriod = signal<PaymentPeriod | 'new' | null>(null);
  protected periodForm = this.emptyPeriod();
  protected readonly periodError = signal<string | null>(null);

  protected readonly modes = signal<PaymentMode[] | null>(null);
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');
  protected readonly busy = signal(false);

  protected readonly modeFields: FilterField[] = [
    { key: 'code', label: 'Code' },
    { key: 'label', label: 'Libellé' },
    { key: 'percentThisYear', label: 'Part de l’année (%)' },
    {
      key: 'active',
      label: 'État',
      type: 'select',
      options: [
        { value: 'true', label: 'Actif' },
        { value: 'false', label: 'Inactif' },
      ],
    },
  ];
  protected readonly modeFilters = signal<FilterValues>({});
  protected readonly shownModes = computed(() => applyFilters(this.modes() ?? [], this.modeFields, this.modeFilters()));
  protected readonly modeCard = (m: PaymentMode): RecordCard => ({
    title: `${m.code} · ${m.label}`,
    subtitle: this.stepsText(m),
    measure: { value: m.percentThisYear, text: `${m.percentThisYear} % cette année` },
    status: { label: m.active ? 'Actif' : 'Inactif', tone: m.active ? 'success' : '' },
    facts: [['Tranches', m.steps.length]],
  });

  protected readonly editing = signal<PaymentMode | 'new' | null>(null);
  protected code = '';
  protected label = '';
  protected description = '';
  protected readonly steps = signal<Step[]>([]);
  protected readonly formError = signal<string | null>(null);
  protected readonly stepTotal = computed(() =>
    Math.round(this.steps().reduce((t, s) => t + (Number(s.percent) || 0), 0) * 100) / 100,
  );

  constructor() {
    this.load();
  }

  private load(): void {
    this.api.get<PaymentMode[]>('/finances/payment-modes').subscribe({
      next: (m) => this.modes.set(m),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<PaymentPeriod[]>('/finances/payment-periods').subscribe({
      next: (p) => this.periods.set([...p].sort(byPayOrder)),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected when(s: Step): string {
    const period = this.periods().find((p) => p.id === s.periodId);
    if (period) {
      return period.label;
    }
    if (s.afterGraduation) {
      return s.monthsAfterGraduation ? `${s.monthsAfterGraduation} mois après le diplôme` : 'Au diplôme';
    }
    return `${s.dueDay} ${MONTHS[(s.dueMonth ?? 1) - 1]}`;
  }

  /** The tranches not yet used by another line of the mode being edited (plus the line's own). */
  protected periodsFor(index: number): PaymentPeriod[] {
    const used = new Set(this.steps().filter((_, i) => i !== index).map((s) => s.periodId));
    return this.periods().filter((p) => !used.has(p.id));
  }

  /** How much of the mode is paid during the studies and after. */
  protected readonly split = computed(() => {
    const after = new Set(this.periods().filter((p) => p.afterStudies).map((p) => p.id));
    let during = 0;
    let later = 0;
    for (const s of this.steps()) {
      if (s.periodId && after.has(s.periodId)) {
        later += Number(s.percent) || 0;
      } else {
        during += Number(s.percent) || 0;
      }
    }
    return { during: Math.round(during * 100) / 100, after: Math.round(later * 100) / 100 };
  });

  // ---- Tranches

  private emptyPeriod() {
    return {
      label: '',
      afterStudies: false,
      startMonth: 9,
      startDay: 1,
      endMonth: 3,
      endDay: 31,
      startMonthsAfter: 1,
      endMonthsAfter: 6,
    };
  }

  protected startPeriod(p?: PaymentPeriod): void {
    this.periodForm = p
      ? {
          label: p.label,
          afterStudies: p.afterStudies,
          startMonth: p.startMonth ?? 9,
          startDay: p.startDay ?? 1,
          endMonth: p.endMonth ?? 3,
          endDay: p.endDay ?? 31,
          startMonthsAfter: p.startMonthsAfter ?? 1,
          endMonthsAfter: p.endMonthsAfter ?? 6,
        }
      : this.emptyPeriod();
    this.periodError.set(null);
    this.editingPeriod.set(p ?? 'new');
  }

  protected savePeriod(): void {
    const f = this.periodForm;
    const body = {
      label: f.label.trim(),
      afterStudies: f.afterStudies,
      startMonth: Number(f.startMonth),
      startDay: Number(f.startDay),
      endMonth: Number(f.endMonth),
      endDay: Number(f.endDay),
      startMonthsAfter: Number(f.startMonthsAfter),
      endMonthsAfter: Number(f.endMonthsAfter),
    };
    const editing = this.editingPeriod();
    const call =
      editing && editing !== 'new'
        ? this.api.put(`/finances/payment-periods/${editing.id}`, body)
        : this.api.post('/finances/payment-periods', body);
    call.subscribe({
      next: () => {
        this.editingPeriod.set(null);
        this.notice.set('Tranche enregistrée.');
        this.load();
      },
      error: (e) => this.periodError.set(errorMessage(e)),
    });
  }

  protected periodActions(p: PaymentPeriod): (RowAction | null)[] {
    const ref = { type: 'PaymentPeriod', id: p.id, what: `la tranche « ${p.label} »` };
    const done = () => this.load();
    return [
      this.act.edit({ ...ref, type: 'PaymentMode' }, () => this.startPeriod(p)),
      this.act.remove(ref, done, this.usedBy(p) ? `utilisée par ${this.usedBy(p)}` : null),
    ];
  }

  /** The modes using a tranche, by code (a used tranche cannot be deleted). */
  protected usedBy(p: PaymentPeriod): string {
    return (this.modes() ?? [])
      .filter((m) => m.steps.some((s) => s.periodId === p.id))
      .map((m) => m.code)
      .join(', ');
  }

  protected startEdit(mode?: PaymentMode): void {
    this.code = mode?.code ?? '';
    this.label = mode?.label ?? '';
    this.description = mode?.description ?? '';
    this.steps.set(
      mode?.steps.map((s) => ({ ...s })) ?? [{ percent: 100, periodId: this.periods()[0]?.id ?? null }],
    );
    this.formError.set(null);
    this.editing.set(mode ?? 'new');
  }

  protected addStep(): void {
    const left = Math.max(0, 100 - this.stepTotal());
    this.steps.update((list) => [...list, { percent: left || null, periodId: this.periodsFor(list.length)[0]?.id ?? null }]);
  }

  protected removeStep(index: number): void {
    this.steps.update((list) => list.filter((_, i) => i !== index));
  }

  protected setStep(index: number, change: Partial<Step>): void {
    this.steps.update((list) => list.map((s, i) => (i === index ? { ...s, ...change } : s)));
  }

  protected save(): void {
    if (this.stepTotal() !== 100) {
      this.formError.set(`Le total des tranches doit faire 100 % (actuellement ${this.stepTotal()} %).`);
      return;
    }
    if (this.steps().some((s) => !s.periodId)) {
      this.formError.set('Choisissez la tranche de chaque part.');
      return;
    }
    const body = {
      code: this.code,
      label: this.label,
      description: this.description,
      steps: this.steps().map((s) => ({ periodId: s.periodId, percent: Number(s.percent) })),
    };
    const editing = this.editing();
    const call =
      editing && editing !== 'new'
        ? this.api.put(`/finances/payment-modes/${editing.id}`, body)
        : this.api.post('/finances/payment-modes', body);
    call.subscribe({
      next: () => {
        this.editing.set(null);
        this.notice.set('Mode de paiement enregistré.');
        this.load();
      },
      error: (e) => this.formError.set(errorMessage(e)),
    });
  }

  protected editTitle(): string {
    const e = this.editing();
    return e && e !== 'new' ? `Modifier ${e.code}` : 'Nouveau mode de paiement';
  }

  protected stepsText(m: PaymentMode): string {
    return m.steps.map((s) => `${s.percent} % ${this.when(s)}`).join(' · ');
  }

  protected actionsOf(m: PaymentMode): (RowAction | null)[] {
    const ref = { type: 'PaymentMode', id: m.id, what: `le mode « ${m.code} »` };
    const done = () => this.load();
    return [this.act.edit(ref, () => this.startEdit(m)), this.act.activation(ref, m.active, done), this.act.remove(ref, done)];
  }
}
