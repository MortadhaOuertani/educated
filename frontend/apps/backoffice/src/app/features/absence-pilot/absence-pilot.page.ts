import { ActivatedRoute } from '@angular/router';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage } from '@edu/core';
import {
  RecordViewsComponent,
  RecordCard,
  ComboboxComponent,
  FilterBarComponent,
  FilterField,
  FilterValues,
  applyFilters,
} from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import { PERIOD_PRESETS, PeriodPreset, rangeOf } from '../../shared/period';

/** Absences of a class, or of a subject in a class (GET /api/assiduite/absence-pilot). */
export interface Rate {
  id: string | null;
  label: string;
  detail: string | null;
  lines: number;
  absences: number;
  unjustified: number;
  late: number;
  percent: number;
}

interface Pilot {
  from: string;
  to: string;
  atRiskPercent: number;
  criticalPercent: number;
  callsDue: number;
  callsDone: number;
  overall: Rate;
  byClass: Rate[];
  bySubject: Rate[];
}

/** "ok", "risk" or "critical" against the thresholds of the attendance rules. */
export function levelOf(percent: number, atRisk: number, critical: number): 'ok' | 'risk' | 'critical' {
  if (percent >= critical) {
    return 'critical';
  }
  return percent >= atRisk ? 'risk' : 'ok';
}

/**
 * Pilotage des absences: for a period (and a class or all of them), the absence rate, the calls made, then the
 * rates by class and by subject, each coloured against the thresholds of the attendance rules. Only confirmed calls
 * count.
 */
@Component({
  selector: 'edu-absence-pilot-page',
  imports: [RecordViewsComponent, ComboboxComponent, DatePipe, DecimalPipe, FormsModule, FilterBarComponent],
  templateUrl: './absence-pilot.page.html',
})
export class AbsencePilotPage {
  private readonly api = inject(ApiService);
  protected readonly year = inject(CurrentYearService);

  protected readonly presets = PERIOD_PRESETS.filter((p) => p.value !== 'nextWeek');
  protected readonly preset = signal<PeriodPreset>('month');
  protected from = '';
  protected to = '';
  protected classId = '';
  protected readonly pilot = signal<Pilot | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  /** By class or by subject: one menu entry each (route data `tab`). */
  protected readonly tab = signal<'class' | 'subject'>(inject(ActivatedRoute).snapshot.data['tab'] ?? 'class');

  protected readonly fields = computed<FilterField[]>(() =>
    this.tab() === 'class'
      ? [{ key: 'label', label: 'Classe' }]
      : [
          { key: 'label', label: 'Matière' },
          { key: 'detail', label: 'Classe' },
        ],
  );
  protected readonly filters = signal<FilterValues>({});
  protected readonly rows = computed(() => {
    const p = this.pilot();
    const list = (this.tab() === 'class' ? p?.byClass : p?.bySubject) ?? [];
    return applyFilters(list, this.fields(), this.filters());
  });
  protected readonly card = (r: ReturnType<typeof this.rows>[number]): RecordCard => ({
    title: r.label,
    subtitle: r.detail,
    measure: {
      value: r.percent,
      max: 100,
      text: `${r.percent.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`,
    },
    facts: [
      ['Absences', r.absences],
      ['Non justifiées', r.unjustified],
      ['Retards', r.late],
    ],
  });
  protected readonly callsPercent = computed(() => {
    const p = this.pilot();
    return p && p.callsDue > 0 ? Math.round((p.callsDone / p.callsDue) * 100) : null;
  });
  protected readonly aboveThreshold = computed(() => {
    const p = this.pilot();
    return p ? p.byClass.filter((r) => r.percent >= p.atRiskPercent).length : 0;
  });

  constructor() {
    this.year.load();
    this.choose('month');
  }

  protected level(rate: Rate): 'ok' | 'risk' | 'critical' {
    const p = this.pilot();
    return p ? levelOf(rate.percent, p.atRiskPercent, p.criticalPercent) : 'ok';
  }

  /** Width of a rate bar: the scale tops at twice the critical threshold so small rates stay visible. */
  protected barWidth(rate: Rate): number {
    const p = this.pilot();
    const top = Math.max(1, (p?.criticalPercent ?? 50) * 2);
    return Math.min(100, (rate.percent / top) * 100);
  }

  protected choose(preset: PeriodPreset): void {
    this.preset.set(preset);
    const range = rangeOf(preset, new Date(), this.year.year()?.periods ?? []);
    if (range) {
      this.from = range.from;
      this.to = range.to;
      this.load();
    }
  }

  protected load(): void {
    if (!this.from || !this.to) {
      return;
    }
    this.loading.set(true);
    const query: Record<string, string> = { from: this.from, to: this.to };
    if (this.classId) {
      query['schoolClassId'] = this.classId;
    }
    this.api.get<Pilot>('/assiduite/absence-pilot', query).subscribe({
      next: (pilot) => {
        this.pilot.set(pilot);
        this.loading.set(false);
        this.error.set(null);
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.loading.set(false);
      },
    });
  }
}
