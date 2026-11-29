import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, LocalizedText, SessionService, errorMessage } from '@edu/core';
import {
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  applyFilters,
  EmptyStateComponent,
} from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import { ArchiveService } from '../../shared/archive.service';
import { Timetable, plannedWeeks, publishedWeeks, weeksOf } from './timetables.model';

interface Level {
  id: string;
  code: string;
  name: LocalizedText;
}

const STATUS: Record<string, { label: string; badge: string }> = {
  PUBLISHED: { label: 'Publié', badge: 'badge-success' },
  DRAFT: { label: 'Brouillon', badge: 'badge-info' },
  NONE: { label: 'Pas encore créé', badge: '' },
};

/**
 * Emplois du temps: one line per class of the year for the chosen semester, with its weeks planned and published.
 * A line opens that class's timetable (calendar and subjects to place).
 */
@Component({
  selector: 'edu-timetable-list-page',
  imports: [EmptyStateComponent, FilterBarComponent, IconComponent, RouterLink],
  templateUrl: './timetable-list.page.html',
})
export class TimetableListPage {
  protected readonly session = inject(SessionService);
  protected readonly archive = inject(ArchiveService);
  protected readonly year = inject(CurrentYearService);
  private readonly api = inject(ApiService);

  protected readonly status = STATUS;
  protected readonly periodId = signal('');
  protected readonly periods = computed(() => this.year.year()?.periods ?? []);
  private readonly levels = signal<Level[]>([]);
  private readonly timetables = signal<Timetable[] | null>(null);
  protected readonly filters = signal<FilterValues>({});
  protected readonly error = signal<string | null>(null);

  protected readonly fields = computed<FilterField[]>(() => [
    { key: 'name', label: 'Libellé emploi' },
    {
      key: 'levelId',
      label: 'Niveau',
      type: 'select',
      options: this.levels().map((l) => ({ value: l.id, label: l.name.fr ?? l.code })),
    },
    {
      key: 'classId',
      label: 'Classe',
      type: 'select',
      options: this.year.classes().map((c) => ({ value: c.id, label: c.code })),
    },
    {
      key: 'status',
      label: 'Statut',
      type: 'select',
      options: Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label })),
    },
  ]);

  /** Each class with its timetable for the semester (published first, else the draft) and its weeks. */
  protected readonly rows = computed(() => {
    const period = this.periods().find((p) => p.id === this.periodId());
    const levels = new Map(this.levels().map((l) => [l.id, l]));
    const all = (this.timetables() ?? []).filter((t) => t.status !== 'ARCHIVED');
    return this.year
      .classes()
      .map((c) => {
        const mine = all.filter((t) => t.schoolClassId === c.id);
        const main = mine.find((t) => t.status === 'PUBLISHED') ?? mine.find((t) => t.status === 'DRAFT') ?? null;
        const draft = mine.find((t) => t.status === 'DRAFT') ?? null;
        const weeks = weeksOf(
          period?.parts ?? [],
          main?.validFrom ?? period?.startDate ?? '',
          main?.validTo ?? period?.endDate ?? '',
        );
        const planned = new Set<number>();
        mine.forEach((t) => plannedWeeks(t, weeks).forEach((n) => planned.add(n)));
        const level = levels.get(c.studyLevelId);
        return {
          id: c.id,
          classId: c.id,
          code: c.code,
          levelId: c.studyLevelId,
          level: level?.name.fr ?? level?.code ?? '',
          name: main?.name ?? '',
          status: main?.status ?? 'NONE',
          draft,
          planned: [...planned].sort((a, b) => a - b),
          published: [
            ...publishedWeeks(
              mine.flatMap((t) => t.sessionDates ?? []),
              weeks,
            ),
          ].sort((a, b) => a - b),
        };
      })
      .sort((a, b) => a.code.localeCompare(b.code));
  });
  protected readonly shown = computed(() => applyFilters(this.rows(), this.fields(), this.filters()));
  protected readonly periodCode = computed(() => this.periods().find((p) => p.id === this.periodId())?.code ?? '');

  constructor() {
    this.year.load();
    this.api.get<Level[]>('/parametrage/study-levels').subscribe({
      next: (list) => this.levels.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
    // The semester of today (or the first one) once the year is known, and again when another year is chosen.
    effect(() => {
      const periods = this.periods();
      const periodId = untracked(this.periodId);
      if (!periods.some((p) => p.id === periodId) && periods.length > 0) {
        const today = new Date().toISOString().slice(0, 10);
        const current = periods.find((p) => p.startDate <= today && today <= p.endDate) ?? periods[0];
        untracked(() => this.choosePeriod(current.id));
      }
    });
  }

  protected choosePeriod(id: string): void {
    this.periodId.set(id);
    this.load();
  }

  protected async removeDraft(row: { code: string; draft: Timetable | null }): Promise<void> {
    if (!row.draft) {
      return;
    }
    const result = await this.archive.remove(
      'Timetable',
      row.draft.id,
      `le brouillon d'emploi du temps de ${row.code}`,
    );
    if (result === null) {
      this.load();
    } else if (result !== 'cancelled') {
      this.error.set(result);
    }
  }

  private load(): void {
    this.timetables.set(null);
    this.api.get<Timetable[]>('/emploidutemps/timetables', { academicPeriodId: this.periodId() }).subscribe({
      next: (list) => {
        this.timetables.set(list);
        this.error.set(null);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
