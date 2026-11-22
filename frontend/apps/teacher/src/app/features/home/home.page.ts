import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ApiService, SessionService, addDays, errorMessage, isoDate, shortTime, LiveService } from '@edu/core';
import { EmptyStateComponent, IconComponent, WelcomeArtComponent } from '@edu/ui';
import {
  HomeSession,
  INVIGILATION_ROLE,
  Invigilation,
  SupervisedInternship,
  sessionsAfter,
  sessionsOn,
  upcomingInvigilations,
} from './home.model';

/** Teacher home: today's sessions, what is waiting for the teacher and the next invigilations. */
@Component({
  selector: 'edu-home-page',
  imports: [DatePipe, RouterLink, EmptyStateComponent, IconComponent, WelcomeArtComponent],
  templateUrl: './home.page.html',
})
export class HomePage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);

  protected readonly time = shortTime;
  protected readonly roleLabel = INVIGILATION_ROLE;
  protected readonly today = isoDate(new Date());
  protected readonly sessions = signal<HomeSession[]>([]);
  protected readonly invigilations = signal<Invigilation[]>([]);
  protected readonly internships = signal<SupervisedInternship[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly todaySessions = computed(() => sessionsOn(this.sessions(), this.today));
  protected readonly nextSessions = computed(() => sessionsAfter(this.sessions(), this.today, 5));
  protected readonly nextInvigilations = computed(() => upcomingInvigilations(this.invigilations(), this.today, 3));
  /** Sessions of the next seven days that still take place. */
  protected readonly weekCount = computed(() => this.sessions().filter((s) => s.status !== 'CANCELLED').length);
  protected readonly defensesToAuthorize = computed(
    () => this.internships().filter((i) => i.status === 'DEFENSE_REQUESTED').length,
  );

  constructor() {
    // A notification (grade published, absence recorded, request processed...) refreshes the figures.
    inject(LiveService)
      .notifications.pipe(takeUntilDestroyed())
      .subscribe(() => this.refresh());
    this.refresh();
  }

  /** Loads everything the home page shows; called again when a notification arrives live. */
  private refresh(): void {
    this.loadSessions();
    this.api.get<Invigilation[]>('/teacher/invigilations').subscribe({
      next: (items) => this.invigilations.set(items),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<SupervisedInternship[]>('/teacher/internships').subscribe({
      next: (items) => this.internships.set(items),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadSessions(): void {
    const from = this.today;
    const to = isoDate(addDays(new Date(), 6));
    this.api.get<HomeSession[]>('/teacher/sessions', { from, to }).subscribe({
      next: (sessions) => {
        this.sessions.set(sessions);
        this.loading.set(false);
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.loading.set(false);
      },
    });
  }
}
