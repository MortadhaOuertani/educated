import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  ApiService,
  ASSESSMENT_TYPE,
  DocumentRequest,
  LocalizedText,
  SessionService,
  StudentProfile,
  errorMessage,
  isoDate,
  shortTime,
  LiveService,
} from '@edu/core';
import { IconComponent, plainText } from '@edu/ui';
import { GRADE_REASON, Grade } from '../../shared/grades';
import {
  AcademicCalendar,
  CALENDAR_KIND,
  CalendarEvent,
  HomeSession,
  HomeStatistic,
  absenceRate,
  calendarBar,
  comingEvents,
} from './home.model';

interface NewsItem {
  id: string;
  title: string;
  body: string | null;
  coverUrl: string | null;
  startDate: string | null;
  publishedAt: string | null;
  authorName: string;
}

interface DocumentType {
  id: string;
  code: string;
  label: LocalizedText;
}

/** The documents offered first when the student has not asked for any yet. */
const USUAL_DOCUMENTS = ['ATTESTATION_PRESENCE', 'ATTESTATION_INSCRIPTION', 'ATTESTATION_PAIEMENT', 'ATTESTATION_REUSSITE'];

/**
 * Home of the student portal, in the order a student looks for things: a greeting, today's classes, the news, the
 * documents they ask for most, the academic calendar of the year, and how much they have been absent.
 */
@Component({
  selector: 'edu-home-page',
  imports: [DatePipe, DecimalPipe, RouterLink, IconComponent],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage {
  private readonly api = inject(ApiService);
  protected readonly session = inject(SessionService);

  protected readonly time = shortTime;
  protected readonly kinds = CALENDAR_KIND;
  protected readonly today = isoDate(new Date());
  protected readonly profile = signal<StudentProfile | null>(null);
  protected readonly sessions = signal<HomeSession[] | null>(null);
  protected readonly statistics = signal<HomeStatistic[] | null>(null);
  protected readonly news = signal<NewsItem[] | null>(null);
  protected readonly calendar = signal<AcademicCalendar | null>(null);
  /** The published grades (null while loading); the card shows the first six. */
  protected readonly grades = signal<Grade[] | null>(null);
  protected readonly assessmentLabels = ASSESSMENT_TYPE;
  protected readonly gradeReasons = GRADE_REASON;
  private readonly types = signal<DocumentType[]>([]);
  private readonly requests = signal<DocumentRequest[]>([]);
  protected readonly error = signal<string | null>(null);

  protected readonly firstName = computed(
    () => this.profile()?.student.person.firstName ?? this.session.displayName().split(' ')[0] ?? '',
  );
  protected readonly greeting = computed(() => {
    const hour = new Date().getHours();
    return hour < 18 ? 'Bonjour' : 'Bonsoir';
  });

  /** Today's sessions, in time order; cancelled ones stay so the student sees them. */
  protected readonly todaySessions = computed(() =>
    (this.sessions() ?? []).filter((s) => s.date === this.today).sort((a, b) => a.startTime.localeCompare(b.startTime)),
  );
  /** The session going on now, or the next one today. */
  protected readonly currentId = computed(() => {
    const now = new Date().toTimeString().slice(0, 8);
    return this.todaySessions().find((s) => s.status !== 'CANCELLED' && s.endTime > now)?.id ?? null;
  });

  protected readonly absence = computed(() => absenceRate(this.statistics() ?? []));
  /** The ring of the absence rate: full at 20 % (the usual exclusion threshold). */
  protected readonly ringPct = computed(() => Math.min(100, (this.absence().rate / 20) * 100));

  /** The documents this student asked for most, else the usual ones; four at most. */
  protected readonly frequentDocuments = computed(() => {
    const types = this.types();
    const counts = new Map<string, number>();
    this.requests().forEach((r) => counts.set(r.documentType.id, (counts.get(r.documentType.id) ?? 0) + 1));
    const mine = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => types.find((t) => t.id === id));
    const usual = USUAL_DOCUMENTS.map(
      (code) => types.find((t) => t.code === code && /fran/i.test(t.label.fr ?? '')) ?? types.find((t) => t.code === code),
    );
    const list: DocumentType[] = [];
    for (const t of [...mine, ...usual, ...types]) {
      if (t && !list.some((x) => x.id === t.id)) {
        list.push(t);
      }
    }
    return list.slice(0, 4).map((t) => ({ ...t, times: counts.get(t.id) ?? 0 }));
  });

  protected readonly bars = computed(() => {
    const c = this.calendar();
    if (!c?.startDate || !c.endDate) {
      return [];
    }
    return c.events.map((e) => ({ ...e, ...calendarBar(e, c.startDate!, c.endDate!) }));
  });
  protected readonly todayLeft = computed(() => {
    const c = this.calendar();
    return c?.startDate && c.endDate ? calendarBar({ startDate: this.today, endDate: this.today }, c.startDate, c.endDate).left : null;
  });
  protected readonly upcoming = computed(() => comingEvents(this.calendar()?.events ?? [], this.today, 6));
  protected readonly months = computed(() => {
    const c = this.calendar();
    if (!c?.startDate || !c.endDate) {
      return [];
    }
    const out: { label: string; left: number }[] = [];
    const d = new Date(c.startDate + 'T00:00:00');
    d.setDate(1);
    while (isoDate(d) <= c.endDate) {
      const iso = isoDate(d) < c.startDate ? c.startDate : isoDate(d);
      out.push({
        label: d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''),
        left: calendarBar({ startDate: iso, endDate: iso }, c.startDate, c.endDate).left,
      });
      d.setMonth(d.getMonth() + 1);
    }
    return out;
  });

  constructor() {
    // A notification (absence recorded, news published...) refreshes the figures.
    inject(LiveService)
      .notifications.pipe(takeUntilDestroyed())
      .subscribe(() => this.refresh());
    this.refresh();
  }

  protected snippet(n: NewsItem): string {
    const text = plainText(n.body);
    return text.length > 140 ? text.slice(0, 140) + '…' : text;
  }

  protected isNow(s: HomeSession): boolean {
    return s.id === this.currentId();
  }

  protected range(e: CalendarEvent): string {
    const f = (iso: string, year = false) =>
      new Date(iso + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
    return e.startDate === e.endDate ? f(e.startDate, true) : `${f(e.startDate)} → ${f(e.endDate, true)}`;
  }

  protected isCurrent(e: CalendarEvent): boolean {
    return e.startDate <= this.today && this.today <= e.endDate;
  }

  private refresh(): void {
    this.load<StudentProfile>('/student/profile', (p) => this.profile.set(p));
    this.load<HomeSession[]>('/student/timetable', (list) => this.sessions.set(list), { from: this.today, to: this.today });
    this.load<{ statistics: HomeStatistic[] }>('/student/absences', (a) => this.statistics.set(a.statistics));
    this.load<NewsItem[]>('/me/news', (list) => this.news.set(list.slice(0, 3)));
    this.load<AcademicCalendar>('/me/academic-calendar', (c) => this.calendar.set(c));
    this.load<Grade[]>('/student/grades', (list) => this.grades.set(list));
    this.load<DocumentType[]>('/scolarite/document-types', (list) => this.types.set(list));
    this.load<DocumentRequest[]>('/student/document-requests', (list) => this.requests.set(list));
  }

  private load<T>(path: string, next: (value: T) => void, params?: Record<string, string>): void {
    this.api.get<T>(path, params).subscribe({ next, error: (e) => this.error.set(errorMessage(e)) });
  }
}
