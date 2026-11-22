import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ApiService, SessionService, errorMessage, isoDate, shortTime, LiveService } from '@edu/core';
import { CurrentYearService } from '../../core/current-year.service';
import {
  AbsenceRequest,
  CallStatus,
  DaySession,
  Policy,
  SHEET_STATUS,
  Sheet,
  TeacherHours,
  TeacherOption,
  hoursToValidate,
} from './attendance.model';

type Tab = 'requests' | 'calls' | 'hours';

/**
 * Assiduité: students' justification requests, the call sheets of a day (the scolarité takes or corrects a call a
 * teacher could not do), and the teachers' hours to validate before they are paid.
 */
@Component({
  selector: 'edu-attendance-page',
  imports: [DatePipe, FormsModule],
  templateUrl: './attendance.page.html',
})
export class AttendancePage {
  private readonly api = inject(ApiService);
  protected readonly session = inject(SessionService);
  protected readonly year = inject(CurrentYearService);

  protected readonly time = shortTime;
  protected readonly sheetStatus = SHEET_STATUS;
  protected readonly canReview = this.session.can('StudentAbsenceRequest', 'WRITE');
  protected readonly tab = signal<Tab>('requests');
  protected readonly requests = signal<AbsenceRequest[]>([]);
  protected readonly policy = signal<Policy | null>(null);
  protected readonly daySessions = signal<DaySession[]>([]);
  protected readonly sheet = signal<Sheet | null>(null);
  protected readonly teachers = signal<TeacherOption[]>([]);
  protected readonly hours = signal<TeacherHours[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly pendingHours = computed(() => hoursToValidate(this.hours()));

  protected callClassId = '';
  protected callDate = isoDate(new Date());
  protected hoursQuery = { teacherId: '', from: '', to: isoDate(new Date()) };

  constructor() {
    // A new StudentAbsenceRequest sent while the page is open appears without reloading.
    inject(LiveService)
      .work.pipe(takeUntilDestroyed())
      .subscribe((work) => {
        if (work.kind === 'StudentAbsenceRequest') {
          this.loadRequests();
        }
      });
    this.year.load();
    this.loadRequests();
    if (this.session.can('AttendancePolicy', 'READ')) {
      this.api.get<Policy>('/assiduite/policy').subscribe({
        next: (policy) => this.policy.set(policy),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  protected show(tab: Tab): void {
    this.tab.set(tab);
    this.notice.set(null);
    if (tab === 'hours' && this.teachers().length === 0) {
      this.api.get<TeacherOption[]>('/pedagogie/teachers').subscribe({
        next: (list) => this.teachers.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  protected teacherLabel(t: TeacherOption): string {
    return `${(t.person.lastName ?? '').toUpperCase()} ${t.person.firstName ?? ''}`.trim();
  }

  protected review(request: AbsenceRequest, status: 'APPROVED' | 'REJECTED'): void {
    this.api.patch(`/assiduite/absence-requests/${request.id}`, { status }).subscribe({
      next: () => {
        this.done(status === 'APPROVED' ? 'Absences de la période justifiées.' : 'Demande refusée.');
        this.loadRequests();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected loadDay(): void {
    this.sheet.set(null);
    if (!this.callClassId || !this.callDate) {
      return;
    }
    const query = { schoolClassId: this.callClassId, from: this.callDate, to: this.callDate };
    this.api.get<DaySession[]>('/emploidutemps/sessions', query).subscribe({
      next: (list) => this.daySessions.set(list.filter((s) => s.status !== 'CANCELLED')),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected openSheet(daySession: DaySession): void {
    this.api.get<Sheet>(`/assiduite/sessions/${daySession.id}/attendance`).subscribe({
      next: (sheet) => {
        this.error.set(null);
        this.sheet.set(sheet);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected setStatus(sheet: Sheet, studentId: string, status: CallStatus): void {
    const records = sheet.records.map((r) =>
      r.studentId === studentId ? { ...r, status, lateMinutes: status === 'LATE' ? (r.lateMinutes ?? 10) : null } : r,
    );
    this.sheet.set({ ...sheet, records });
  }

  protected saveSheet(sheet: Sheet, confirmAfter: boolean): void {
    const records = sheet.records.map((r) => ({
      studentId: r.studentId,
      status: r.status,
      lateMinutes: r.lateMinutes,
    }));
    this.api.put<Sheet>(`/assiduite/sessions/${sheet.sessionId}/attendance`, { records }).subscribe({
      next: (saved) => {
        this.sheet.set(saved);
        if (confirmAfter) {
          this.confirmSheet(saved);
        } else {
          this.done('Appel enregistré.');
        }
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected loadHours(): void {
    const q = this.hoursQuery;
    if (!q.teacherId || !q.from || !q.to) {
      return;
    }
    this.api.get<TeacherHours[]>('/assiduite/teacher-hours', q).subscribe({
      next: (list) => this.hours.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected validate(line: TeacherHours): void {
    this.api.post<TeacherHours>(`/assiduite/teacher-hours/${line.id}/validate`, {}).subscribe({
      next: (updated) => this.hours.update((list) => list.map((l) => (l.id === updated.id ? updated : l))),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private confirmSheet(sheet: Sheet): void {
    this.api.post<Sheet>(`/assiduite/sessions/${sheet.sessionId}/attendance/confirm`, {}).subscribe({
      next: (confirmed) => {
        this.sheet.set(confirmed);
        this.done('Appel confirmé : les absents et leurs responsables sont prévenus.');
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private done(message: string): void {
    this.error.set(null);
    this.notice.set(message);
  }

  private loadRequests(): void {
    this.api.get<AbsenceRequest[]>('/assiduite/absence-requests', { status: 'PENDING' }).subscribe({
      next: (list) => this.requests.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
