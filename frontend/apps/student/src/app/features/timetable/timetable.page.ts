import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService, LiveService, errorMessage, shortTime } from '@edu/core';
import { CalendarComponent, CalendarRange, IconComponent } from '@edu/ui';
import { SESSION_TYPE, Session, toCalendarEvents } from './timetable.model';

/**
 * Emploi du temps: the sessions of the student's class in a full-page calendar (week, month or list). Clicking a
 * session shows its teacher, room and kind above the calendar, or why it was cancelled.
 */
@Component({
  selector: 'edu-timetable-page',
  imports: [DatePipe, CalendarComponent, IconComponent],
  templateUrl: './timetable.page.html',
})
export class TimetablePage {
  private readonly api = inject(ApiService);

  protected readonly types = SESSION_TYPE;
  protected readonly time = shortTime;
  protected readonly sessions = signal<Session[]>([]);
  protected readonly events = computed(() => toCalendarEvents(this.sessions()));
  protected readonly selected = signal<Session | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    inject(LiveService)
      .notifications.pipe(takeUntilDestroyed())
      .subscribe((notification) => {
        if (this.range && (notification.targetType === 'Session' || notification.targetType === 'MakeUpRequest')) {
          this.load(this.range);
        }
      });
  }

  /** The days on screen, reloaded when a session is cancelled or added while the page is open. */
  private range: CalendarRange | null = null;

  /** The calendar moved to other days: load their sessions. */
  protected load(range: CalendarRange): void {
    this.range = range;
    this.api.get<Session[]>('/student/timetable', { from: range.from, to: range.to }).subscribe({
      next: (sessions) => this.sessions.set(sessions),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected select(id: string): void {
    this.selected.set(this.sessions().find((s) => s.id === id) ?? null);
  }
}
