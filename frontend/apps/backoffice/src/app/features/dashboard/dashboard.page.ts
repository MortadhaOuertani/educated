import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ApiService, DocumentRequest, PageResponse, SessionService, Student, isoDate, LiveService } from '@edu/core';
import { EmptyStateComponent, IconComponent, WelcomeArtComponent } from '@edu/ui';
import { buildNav } from '../../core/access';

interface NewsItem {
  id: string;
  title: string;
  publishedAt: string;
}

/**
 * Home of the back office: a greeting, the figures the role may see (each one is loaded only when the role can read
 * that kind of record), the document requests waiting, the news and shortcuts to the allowed screens.
 */
@Component({
  selector: 'edu-dashboard-page',
  imports: [DatePipe, RouterLink, EmptyStateComponent, IconComponent, WelcomeArtComponent],
  templateUrl: './dashboard.page.html',
})
export class DashboardPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);

  protected readonly today = isoDate(new Date());
  protected readonly students = signal<number | null>(null);
  protected readonly pendingRequests = signal<number | null>(null);
  protected readonly waitingRequests = signal<DocumentRequest[]>([]);
  protected readonly absenceRequests = signal<number | null>(null);
  protected readonly overdue = signal<number | null>(null);
  protected readonly internships = signal<number | null>(null);
  protected readonly news = signal<NewsItem[]>([]);

  /** Shortcuts: the first six screens of the menu this role may open (the dashboard itself left out). */
  protected readonly shortcuts = computed(() =>
    buildNav((type, operation) => this.session.can(type, operation))
      .filter((item) => item.link !== '/')
      .slice(0, 6),
  );
  protected readonly tones = ['tone-blue', 'tone-green', 'tone-violet', 'tone-amber', 'tone-cyan', 'tone-red'];

  constructor() {
    inject(LiveService)
      .work.pipe(takeUntilDestroyed())
      .subscribe(() => this.load());
    this.load();
  }

  /** Loads the figures the role may see; called again when new work arrives live. */
  private load(): void {
    if (this.session.can('Student', 'READ')) {
      this.api.get<PageResponse<Student>>('/scolarite/students', { size: 1 }).subscribe({
        next: (page) => this.students.set(page.totalElements),
      });
    }
    if (this.session.can('DocumentRequest', 'READ')) {
      this.api
        .get<PageResponse<DocumentRequest>>('/scolarite/document-requests', { status: 'SUBMITTED', size: 5 })
        .subscribe({
          next: (page) => {
            this.pendingRequests.set(page.totalElements);
            this.waitingRequests.set(page.content);
          },
        });
    }
    if (this.session.can('StudentAbsenceRequest', 'READ')) {
      this.api.get<unknown[]>('/assiduite/absence-requests', { status: 'PENDING' }).subscribe({
        next: (list) => this.absenceRequests.set(list.length),
      });
    }
    if (this.session.can('Installment', 'READ')) {
      this.api.get<unknown[]>('/finances/installments/overdue').subscribe({
        next: (list) => this.overdue.set(list.length),
      });
    }
    if (this.session.can('Internship', 'READ')) {
      this.api.get<unknown[]>('/stages/internships', { status: 'PENDING_APPROVAL' }).subscribe({
        next: (list) => this.internships.set(list.length),
      });
    }
    this.api.get<NewsItem[]>('/me/news').subscribe({
      next: (list) => this.news.set(list.slice(0, 4)),
    });
  }
}
