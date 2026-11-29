import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, SessionService, errorMessage } from '@edu/core';
import {
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  ModalComponent,
  applyFilters,
  optionsOf,
  RowAction,
  RowActionsComponent,
  EmptyStateComponent,
} from '@edu/ui';
import { RecordActions } from '../../shared/record-actions.service';

/** Days without classes (GET /api/emploidutemps/calendar-closures). */
interface Closure {
  id: string;
  label: string;
  closureType: 'PUBLIC_HOLIDAY' | 'VACATION' | 'OTHER';
  startDate: string;
  endDate: string;
}

const CLOSURE_TYPE: Record<Closure['closureType'], string> = {
  PUBLIC_HOLIDAY: 'Jour férié',
  VACATION: 'Vacances',
  OTHER: 'Autre fermeture',
};

/** Number of days of a closure, both ends included. */
export function closureDays(closure: Pick<Closure, 'startDate' | 'endDate'>): number {
  const day = 24 * 60 * 60 * 1000;
  return Math.round((Date.parse(closure.endDate) - Date.parse(closure.startDate)) / day) + 1;
}

/**
 * Calendrier universitaire: public holidays and vacations. Timetables published afterwards create no session on
 * these days.
 */
@Component({
  selector: 'edu-university-calendar-page',
  imports: [
    EmptyStateComponent,
    RowActionsComponent,
    DatePipe,
    FormsModule,
    IconComponent,
    ModalComponent,
    FilterBarComponent,
  ],
  templateUrl: './university-calendar.page.html',
})
export class UniversityCalendarPage {
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  private readonly session = inject(SessionService);

  protected readonly types = CLOSURE_TYPE;
  protected readonly days = closureDays;
  protected readonly canCreate = this.session.can('CalendarClosure', 'CREATE');
  protected readonly closures = signal<Closure[] | null>(null);
  protected readonly filterFields: FilterField[] = [
    { key: 'label', label: 'Libellé' },
    { key: 'closureType', label: 'Type', type: 'select', options: optionsOf(CLOSURE_TYPE) },
    { key: 'startDate', label: 'Du', type: 'date' },
    { key: 'endDate', label: 'Au', type: 'date' },
  ];
  protected readonly filters = signal<FilterValues>({});
  protected readonly shown = computed(() => applyFilters(this.closures() ?? [], this.filterFields, this.filters()));
  /** Total of closed days, to show beside the count. */
  protected readonly totalDays = computed(() => (this.closures() ?? []).reduce((sum, c) => sum + closureDays(c), 0));
  protected readonly creating = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected editId: string | null = null;
  protected draft = { label: '', closureType: 'PUBLIC_HOLIDAY' as Closure['closureType'], startDate: '', endDate: '' };

  constructor() {
    this.load();
  }

  protected startCreate(c?: Closure): void {
    this.editId = c?.id ?? null;
    this.draft = {
      label: c?.label ?? '',
      closureType: c?.closureType ?? 'PUBLIC_HOLIDAY',
      startDate: c?.startDate ?? '',
      endDate: c?.endDate ?? '',
    };
    this.creating.set(true);
  }

  /** A single day: the last day follows the first until it is changed. */
  protected onStart(): void {
    if (!this.draft.endDate || this.draft.endDate < this.draft.startDate) {
      this.draft.endDate = this.draft.startDate;
    }
  }

  protected create(): void {
    const body = { ...this.draft, label: this.draft.label.trim() };
    const path = '/emploidutemps/calendar-closures';
    const request = this.editId
      ? this.api.put<Closure>(`${path}/${this.editId}`, body)
      : this.api.post<Closure>(path, body);
    request.subscribe({
      next: (saved) => {
        this.creating.set(false);
        this.error.set(null);
        this.notice.set(
          `« ${saved.label} » enregistré : les emplois du temps publiés ensuite n'auront pas de séance ces jours-là.`,
        );
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private load(): void {
    this.api.get<Closure[]>('/emploidutemps/calendar-closures').subscribe({
      next: (list) => this.closures.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected closureActions(c: Closure): (RowAction | null)[] {
    const ref = { type: 'CalendarClosure', id: c.id, what: `« ${c.label} »` };
    return [
      this.act.edit(ref, () => this.startCreate(c)),
      this.act.remove(ref, () => this.load(), null, `/emploidutemps/calendar-closures/${c.id}`),
    ];
  }
}
