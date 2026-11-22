import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  ASSESSMENT_TYPE,
  ApiService,
  DocumentRequest,
  SessionService,
  StudentProfile,
  addDays,
  errorMessage,
  isoDate,
  shortTime,
  LiveService,
} from '@edu/core';
import { EmptyStateComponent, IconComponent, WelcomeArtComponent } from '@edu/ui';
import {
  HomeExam,
  HomeGrade,
  HomeInstallment,
  HomeNews,
  HomeReportCard,
  HomeSession,
  HomeStatistic,
  attendanceTotals,
  lateInstallments,
  mentionOf,
  nextExam,
  upcomingSessions,
} from './home.model';

/**
 * Home of the student portal: a welcome line with today's classes, the main figures (average, absences, payments,
 * requests), the latest grades, the news, the coming classes and exam, and quick links.
 */
@Component({
  selector: 'edu-home-page',
  imports: [DatePipe, DecimalPipe, RouterLink, EmptyStateComponent, IconComponent, WelcomeArtComponent],
  templateUrl: './home.page.html',
})
export class HomePage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);

  protected readonly time = shortTime;
  protected readonly mention = mentionOf;
  protected readonly assessmentLabels = ASSESSMENT_TYPE;
  protected readonly today = isoDate(new Date());
  protected readonly profile = signal<StudentProfile | null>(null);
  protected readonly sessions = signal<HomeSession[]>([]);
  protected readonly exams = signal<HomeExam[]>([]);
  protected readonly statistics = signal<HomeStatistic[]>([]);
  protected readonly installments = signal<HomeInstallment[] | null>(null);
  protected readonly requests = signal<DocumentRequest[]>([]);
  protected readonly grades = signal<HomeGrade[]>([]);
  protected readonly reportCards = signal<HomeReportCard[]>([]);
  protected readonly news = signal<HomeNews[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly coming = computed(() => upcomingSessions(this.sessions(), this.today, 5));
  protected readonly todayCount = computed(
    () => this.sessions().filter((s) => s.date === this.today && s.status !== 'CANCELLED').length,
  );
  protected readonly exam = computed(() => nextExam(this.exams(), this.today));
  protected readonly attendance = computed(() => attendanceTotals(this.statistics()));
  protected readonly late = computed(() => lateInstallments(this.installments() ?? []));
  protected readonly openRequests = computed(
    () => this.requests().filter((r) => r.status === 'SUBMITTED' || r.status === 'IN_PROGRESS').length,
  );
  /** The last report card published (the list comes oldest first). */
  protected readonly reportCard = computed<HomeReportCard | null>(
    () => this.reportCards()[this.reportCards().length - 1] ?? null,
  );
  protected readonly average = computed(() => this.reportCard()?.average ?? null);
  protected readonly latestGrades = computed(() => this.grades().slice(-5).reverse());

  constructor() {
    // A notification (grade published, absence recorded, request processed...) refreshes the figures.
    inject(LiveService)
      .notifications.pipe(takeUntilDestroyed())
      .subscribe(() => this.refresh());
    this.refresh();
  }

  /** Loads everything the home page shows; called again when a notification arrives live. */
  private refresh(): void {
    this.load<StudentProfile>('/student/profile', (p) => this.profile.set(p));
    const to = isoDate(addDays(new Date(), 7));
    this.api.get<HomeSession[]>('/student/timetable', { from: this.today, to }).subscribe({
      next: (list) => {
        this.sessions.set(list);
        this.loading.set(false);
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.loading.set(false);
      },
    });
    this.load<HomeExam[]>('/student/exams', (list) => this.exams.set(list));
    this.load<{ statistics: HomeStatistic[] }>('/student/absences', (a) => this.statistics.set(a.statistics));
    this.load<DocumentRequest[]>('/student/document-requests', (list) => this.requests.set(list));
    this.load<HomeGrade[]>('/student/grades', (list) => this.grades.set(list));
    this.load<HomeReportCard[]>('/student/report-cards', (list) => this.reportCards.set(list));
    this.load<HomeNews[]>('/me/news', (list) => this.news.set(list.slice(0, 3)));
    this.api
      .get<{ featureKey: string; enabled: boolean }[]>('/parametrage/feature-toggles', { portal: 'STUDENT' })
      .subscribe({
        next: (toggles) => {
          const payments = toggles.find((t) => t.featureKey === 'student.payments');
          if (!payments || payments.enabled) {
            this.load<{ plans: { installments: HomeInstallment[] }[] }>('/student/payments', (account) =>
              this.installments.set(account.plans.flatMap((p) => p.installments)),
            );
          }
        },
        error: (e) => this.error.set(errorMessage(e)),
      });
  }

  private load<T>(path: string, next: (value: T) => void): void {
    this.api.get<T>(path).subscribe({ next, error: (e) => this.error.set(errorMessage(e)) });
  }
}
