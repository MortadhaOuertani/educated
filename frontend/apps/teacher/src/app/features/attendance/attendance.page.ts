import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage, shortTime } from '@edu/core';
import { TilesComponent } from '@edu/ui';
import { AttendanceStatus, CallRecord, Sheet, callTiles, countByStatus } from './attendance.model';

/**
 * Appel: one large Présent / Absent / Retard choice per student (made for a phone in class), a tile per student
 * above the list, then save or confirm. Changes stay possible during the edit window.
 */
@Component({
  selector: 'edu-attendance-page',
  imports: [DatePipe, RouterLink, TilesComponent],
  templateUrl: './attendance.page.html',
})
export class AttendancePage implements OnInit {
  private readonly api = inject(ApiService);

  /** Session id from the route (/seances/:id/appel). */
  readonly id = input.required<string>();

  protected readonly time = shortTime;
  protected readonly sheet = signal<Sheet | null>(null);
  protected readonly records = signal<CallRecord[]>([]);
  protected readonly counts = signal(countByStatus([]));
  protected readonly tiles = computed(() => callTiles(this.records()));
  protected readonly saving = signal(false);
  protected readonly saved = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.api.get<Sheet>(`/teacher/sessions/${this.id()}/attendance`).subscribe({
      next: (sheet) => this.show(sheet),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected mark(record: CallRecord, status: AttendanceStatus): void {
    const lateMinutes = status === 'LATE' ? (record.lateMinutes ?? 10) : null;
    this.records.update((list) =>
      list.map((r) => (r.studentId === record.studentId ? { ...r, status, lateMinutes } : r)),
    );
    this.saved.set(null);
    this.refreshCounts();
  }

  protected setLate(record: CallRecord, value: string): void {
    const minutes = value === '' ? null : Number(value);
    this.records.update((list) =>
      list.map((r) => (r.studentId === record.studentId ? { ...r, lateMinutes: minutes } : r)),
    );
  }

  protected refreshCounts(): void {
    this.counts.set(countByStatus(this.records()));
  }

  protected save(): void {
    const records = this.records().map((r) => ({
      studentId: r.studentId,
      status: r.status,
      lateMinutes: r.lateMinutes,
    }));
    this.saving.set(true);
    this.api.put<Sheet>(`/teacher/sessions/${this.id()}/attendance`, { records }).subscribe({
      next: (sheet) => {
        this.show(sheet);
        this.saved.set('Appel enregistré.');
      },
      error: (e) => this.fail(e),
    });
  }

  /** Saves the current marks, then confirms. */
  protected confirm(): void {
    const records = this.records().map((r) => ({
      studentId: r.studentId,
      status: r.status,
      lateMinutes: r.lateMinutes,
    }));
    this.saving.set(true);
    this.api.put<Sheet>(`/teacher/sessions/${this.id()}/attendance`, { records }).subscribe({
      next: () =>
        this.api.post<Sheet>(`/teacher/sessions/${this.id()}/attendance/confirm`, {}).subscribe({
          next: (sheet) => {
            this.show(sheet);
            this.saved.set('Appel confirmé.');
          },
          error: (e) => this.fail(e),
        }),
      error: (e) => this.fail(e),
    });
  }

  private show(sheet: Sheet): void {
    this.saving.set(false);
    this.sheet.set(sheet);
    this.records.set(sheet.records.map((r) => ({ ...r })));
    this.refreshCounts();
  }

  private fail(error: unknown): void {
    this.saving.set(false);
    this.error.set(errorMessage(error));
  }
}
