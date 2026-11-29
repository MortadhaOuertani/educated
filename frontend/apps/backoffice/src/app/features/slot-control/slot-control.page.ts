import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage, shortTime } from '@edu/core';
import {
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  applyFilters,
  EmptyStateComponent,
} from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import { PERIOD_PRESETS, PeriodPreset, rangeOf } from '../../shared/period';
import {
  ConflictKind,
  ControlSession,
  KIND_LABEL,
  SlotControl,
  groupConflicts,
  overlapText,
  perWeekday,
} from './slot-control.model';

/** What the screen lists: one kind of conflict, or the sessions without a teacher or a room. */
type View = ConflictKind | 'NO_TEACHER' | 'NO_ROOM';

/**
 * Contrôle des créneaux: for a period, the sessions that overlap in the same room, with the same teacher or for the
 * same class, and the sessions without a teacher or a room. Each tile opens its list; conflicts are grouped by room,
 * teacher or class, the most loaded first, with how to fix them.
 */
@Component({
  selector: 'edu-slot-control-page',
  imports: [EmptyStateComponent, DatePipe, FormsModule, RouterLink, IconComponent, FilterBarComponent],
  templateUrl: './slot-control.page.html',
})
export class SlotControlPage {
  private readonly api = inject(ApiService);
  private readonly year = inject(CurrentYearService);

  protected readonly presets = PERIOD_PRESETS;
  protected readonly kinds = KIND_LABEL;
  protected readonly time = shortTime;
  protected readonly overlap = overlapText;
  protected readonly preset = signal<PeriodPreset>('week');
  protected from = '';
  protected to = '';
  protected readonly report = signal<SlotControl | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly view = signal<View>('ROOM');

  protected readonly counts = computed(() => {
    const r = this.report();
    const of = (kind: ConflictKind) => r?.conflicts.filter((c) => c.kind === kind).length ?? 0;
    return {
      ROOM: of('ROOM'),
      TEACHER: of('TEACHER'),
      CLASS: of('CLASS'),
      NO_TEACHER: r?.withoutTeacher.length ?? 0,
      NO_ROOM: r?.withoutRoom.length ?? 0,
    };
  });
  protected readonly toFix = computed(() => {
    const c = this.counts();
    return c.ROOM + c.TEACHER + c.CLASS + c.NO_TEACHER + c.NO_ROOM;
  });
  protected readonly tiles: { view: View; label: string; tone: 'bad' | 'warn' }[] = [
    { view: 'ROOM', label: 'Conflits de salle', tone: 'bad' },
    { view: 'TEACHER', label: "Conflits d'enseignant", tone: 'bad' },
    { view: 'CLASS', label: 'Conflits de classe', tone: 'bad' },
    { view: 'NO_TEACHER', label: 'Sans enseignant', tone: 'warn' },
    { view: 'NO_ROOM', label: 'Sans salle', tone: 'warn' },
  ];
  protected readonly conflictsOfView = computed(() => {
    const view = this.view();
    return this.report()?.conflicts.filter((c) => c.kind === view) ?? [];
  });
  /** Title and resource word of the conflict list shown (Conflits de salle / Salle…). */
  protected readonly kindLabel = computed(
    () => KIND_LABEL[(this.isConflictView() ? this.view() : 'ROOM') as ConflictKind],
  );
  protected readonly groups = computed(() => groupConflicts(this.conflictsOfView()));
  protected readonly days = computed(() => perWeekday(this.conflictsOfView()));
  protected readonly maxDay = computed(() => Math.max(1, ...this.days().map((d) => d.count)));

  protected readonly sessionFields: FilterField[] = [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'classCode', label: 'Classe' },
    { key: 'subjectName', label: 'Matière' },
    { key: 'teacherName', label: 'Enseignant' },
    { key: 'roomCode', label: 'Salle' },
  ];
  protected readonly sessionFilters = signal<FilterValues>({});
  protected readonly sessionsOfView = computed<ControlSession[]>(() => {
    const r = this.report();
    const list = this.view() === 'NO_TEACHER' ? r?.withoutTeacher : this.view() === 'NO_ROOM' ? r?.withoutRoom : [];
    return applyFilters(list ?? [], this.sessionFields, this.sessionFilters());
  });

  constructor() {
    this.year.load();
    this.choose('week');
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

  protected isConflictView(): boolean {
    const view = this.view();
    return view === 'ROOM' || view === 'TEACHER' || view === 'CLASS';
  }

  protected load(): void {
    if (!this.from || !this.to) {
      return;
    }
    this.loading.set(true);
    this.api.get<SlotControl>('/emploidutemps/slot-control', { from: this.from, to: this.to }).subscribe({
      next: (report) => {
        this.report.set(report);
        this.loading.set(false);
        this.error.set(null);
        // Open the first tile that has something to fix.
        const first = this.tiles.find((t) => this.counts()[t.view] > 0);
        if (first) {
          this.view.set(first.view);
        }
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.loading.set(false);
      },
    });
  }
}
