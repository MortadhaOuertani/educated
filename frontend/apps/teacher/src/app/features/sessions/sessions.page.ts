import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, LiveService, errorMessage, shortTime } from '@edu/core';
import { CalendarComponent, CalendarRange, IconComponent } from '@edu/ui';
import {
  CALL_STATE,
  CallState,
  MAKE_UP_STATUS,
  MakeUpRequest,
  TeacherSession,
  statesById,
  toCalendarEvents,
} from './sessions.model';

/**
 * Emploi du temps: the teacher's sessions in a full-page calendar (week, month or list). Clicking a session shows it
 * above the calendar with its call state, the call button and the make-up request.
 */
@Component({
  selector: 'edu-sessions-page',
  imports: [DatePipe, FormsModule, RouterLink, CalendarComponent, IconComponent],
  templateUrl: './sessions.page.html',
})
export class SessionsPage {
  private readonly api = inject(ApiService);

  protected readonly time = shortTime;
  protected readonly makeUpStatus = MAKE_UP_STATUS;
  protected readonly callLabel = CALL_STATE;
  protected readonly sessions = signal<TeacherSession[]>([]);
  protected readonly callStates = signal<Record<string, CallState['state']>>({});
  protected readonly events = computed(() => toCalendarEvents(this.sessions(), this.callStates()));
  protected readonly selected = signal<TeacherSession | null>(null);
  protected readonly makeUps = signal<MakeUpRequest[]>([]);
  protected readonly makeUpFor = signal<TeacherSession | null>(null);
  protected readonly error = signal<string | null>(null);

  protected makeUpDate = '';
  protected makeUpStart = '';
  protected makeUpEnd = '';
  protected makeUpReason = '';

  constructor() {
    inject(LiveService)
      .notifications.pipe(takeUntilDestroyed())
      .subscribe((notification) => {
        if (this.range && (notification.targetType === 'Session' || notification.targetType === 'MakeUpRequest')) {
          this.load(this.range);
        }
      });
    this.loadMakeUps();
  }

  /** The days on screen, reloaded when a session is cancelled or added while the page is open. */
  private range: CalendarRange | null = null;

  /** The calendar moved to other days: load their sessions and call states. */
  protected load(range: CalendarRange): void {
    this.range = range;
    this.api.get<TeacherSession[]>('/teacher/sessions', { from: range.from, to: range.to }).subscribe({
      next: (sessions) => this.sessions.set(sessions),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<CallState[]>('/teacher/call-states', { from: range.from, to: range.to }).subscribe({
      next: (states) => this.callStates.set(statesById(states)),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected select(id: string): void {
    this.selected.set(this.sessions().find((s) => s.id === id) ?? null);
    this.makeUpFor.set(null);
  }

  protected startMakeUp(session: TeacherSession): void {
    this.makeUpFor.set(session);
    this.makeUpDate = '';
    this.makeUpStart = session.startTime.substring(0, 5);
    this.makeUpEnd = session.endTime.substring(0, 5);
    this.makeUpReason = '';
  }

  protected requestMakeUp(session: TeacherSession): void {
    const body = {
      teachingAssignmentId: session.teachingAssignmentId,
      originalOccurrenceId: session.id,
      requestedDate: this.makeUpDate,
      startTime: this.makeUpStart,
      endTime: this.makeUpEnd,
      reason: this.makeUpReason,
    };
    this.api.post('/teacher/make-up-requests', body).subscribe({
      next: () => {
        this.makeUpFor.set(null);
        this.loadMakeUps();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadMakeUps(): void {
    this.api.get<MakeUpRequest[]>('/teacher/make-up-requests').subscribe({
      next: (list) => this.makeUps.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
