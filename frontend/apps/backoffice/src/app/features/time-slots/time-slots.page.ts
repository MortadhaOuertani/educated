import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, SessionService, errorMessage, shortTime } from '@edu/core';
import { SLOT_TYPE, TimeSlotForm, TimeSlotRow, emptySlot, formOf, slotProblem } from './time-slots.model';

/**
 * Créneaux horaires: the standard slots timetables are built from (day slots S1-S4, evening slots S5-S6). Add,
 * change or delete a slot; a slot used by a timetable cannot be deleted (the server explains why).
 */
@Component({
  selector: 'edu-time-slots-page',
  imports: [FormsModule],
  templateUrl: './time-slots.page.html',
})
export class TimeSlotsPage {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

  protected readonly types = SLOT_TYPE;
  protected readonly time = shortTime;
  protected readonly canCreate = this.session.can('TimeSlotTemplate', 'CREATE');
  protected readonly canEdit = this.session.can('TimeSlotTemplate', 'WRITE');
  protected readonly canDelete = this.session.can('TimeSlotTemplate', 'DELETE');
  protected readonly slots = signal<TimeSlotRow[]>([]);
  protected readonly editing = signal<string | null>(null);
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
        this.done(`Créneau ${this.form.code} enregistré.`);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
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
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected remove(slot: TimeSlotRow): void {
    this.api.delete(`/emploidutemps/time-slots/${slot.id}`).subscribe({
      next: () => this.done(`Créneau ${slot.code} supprimé.`),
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
}
