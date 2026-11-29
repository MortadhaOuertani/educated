import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, SessionService, errorMessage, shortTime } from '@edu/core';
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
import { SLOT_TYPE, TimeSlotForm, TimeSlotRow, emptySlot, formOf, slotProblem } from './time-slots.model';
import { RecordActions } from '../../shared/record-actions.service';

/**
 * Créneaux horaires: the standard slots timetables are built from (day slots S1-S4, evening slots S5-S6). Add,
 * change or delete a slot; a slot used by a timetable cannot be deleted (the server explains why).
 */
@Component({
  selector: 'edu-time-slots-page',
  imports: [EmptyStateComponent, RowActionsComponent, FormsModule, IconComponent, ModalComponent, FilterBarComponent],
  templateUrl: './time-slots.page.html',
})
export class TimeSlotsPage {
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  private readonly session = inject(SessionService);

  protected readonly types = SLOT_TYPE;
  protected readonly time = shortTime;
  protected readonly canCreate = this.session.can('TimeSlotTemplate', 'CREATE');
  protected readonly slots = signal<TimeSlotRow[]>([]);
  protected readonly editing = signal<string | null>(null);
  protected readonly editOpen = signal(false);
  protected readonly creating = signal(false);
  protected readonly filterFields: FilterField[] = [
    { key: 'code', label: 'Code' },
    { key: 'orderIndex', label: 'Ordre' },
    { key: 'startTime', label: 'Début' },
    { key: 'endTime', label: 'Fin' },
    { key: 'type', label: 'Type', type: 'select', options: optionsOf(SLOT_TYPE) },
  ];
  protected readonly filters = signal<FilterValues>({});
  protected readonly shown = computed(() => applyFilters(this.slots(), this.filterFields, this.filters()));
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected form: TimeSlotForm = emptySlot();
  protected newSlot: TimeSlotForm = emptySlot();

  constructor() {
    this.load();
  }

  protected edit(slot: TimeSlotRow): void {
    this.form = formOf(slot);
    this.editing.set(slot.id);
    this.editOpen.set(true);
  }

  protected save(slot: TimeSlotRow): void {
    const problem = slotProblem(this.form);
    if (problem) {
      this.error.set(problem);
      return;
    }
    this.api.put(`/emploidutemps/time-slots/${slot.id}`, this.form).subscribe({
      next: () => {
        this.editing.set(null);
        this.editOpen.set(false);
        this.done(`Créneau ${this.form.code} enregistré.`);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  /** Saves the slot open in the edit pop-up. */
  protected saveEditing(): void {
    const slot = this.slots().find((s) => s.id === this.editing());
    if (slot) {
      this.save(slot);
    }
  }

  protected create(): void {
    const problem = slotProblem(this.newSlot);
    if (problem) {
      this.error.set(problem);
      return;
    }
    this.api.post('/emploidutemps/time-slots', this.newSlot).subscribe({
      next: () => {
        this.done(`Créneau ${this.newSlot.code} ajouté.`);
        this.newSlot = emptySlot();
        this.creating.set(false);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private done(message: string): void {
    this.error.set(null);
    this.notice.set(message);
    this.load();
  }

  private load(): void {
    this.api.get<TimeSlotRow[]>('/emploidutemps/time-slots').subscribe({
      next: (list) => this.slots.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected slotActions(s: TimeSlotRow): (RowAction | null)[] {
    const ref = { type: 'TimeSlotTemplate', id: s.id, what: `le créneau ${s.code}` };
    return [
      this.act.edit(ref, () => this.edit(s)),
      this.act.remove(ref, () => this.load(), null, `/emploidutemps/time-slots/${s.id}`),
    ];
  }
}
