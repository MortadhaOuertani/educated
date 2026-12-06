/** A session of the student's class (GET /api/student/timetable). */
export interface HomeSession {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  subjectName: string | null;
  teacherName: string | null;
  roomCode: string | null;
  cancellationReason: string | null;
}

export interface HomeExam {
  id: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  roomCodes: string[];
}

export interface HomeStatistic {
  teachingAssignmentId: string;
  sessions: number;
  unjustifiedAbsences: number;
  level: 'OK' | 'AT_RISK' | 'CRITICAL';
}

export interface HomeNews {
  id: string;
  title: string;
  publishedAt: string;
}

export interface HomeInstallment {
  number: number;
  dueDate: string;
  status: string;
}

/** Sessions from now on (cancelled ones included, so the student sees them), soonest first. */
export function upcomingSessions(sessions: HomeSession[], today: string, limit: number): HomeSession[] {
  return sessions
    .filter((s) => s.date >= today)
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))
    .slice(0, limit);
}

/** The first exam on or after today. */
export function nextExam(exams: HomeExam[], today: string): HomeExam | null {
  return (
    exams
      .filter((e) => e.examDate >= today)
      .sort((a, b) => (a.examDate + a.startTime).localeCompare(b.examDate + b.startTime))[0] ?? null
  );
}

/** Totals of all subjects: sessions counted and unjustified absences, and the worst level reached. */
export function attendanceTotals(statistics: HomeStatistic[]): {
  sessions: number;
  absences: number;
  worst: 'OK' | 'AT_RISK' | 'CRITICAL';
} {
  let sessions = 0;
  let absences = 0;
  let worst: 'OK' | 'AT_RISK' | 'CRITICAL' = 'OK';
  for (const s of statistics) {
    sessions += s.sessions;
    absences += s.unjustifiedAbsences;
    if (s.level === 'CRITICAL' || (s.level === 'AT_RISK' && worst === 'OK')) {
      worst = s.level;
    }
  }
  return { sessions, absences, worst };
}

/** Installments past their date and not fully paid. */
export function lateInstallments(installments: HomeInstallment[]): number {
  return installments.filter((i) => i.status === 'OVERDUE').length;
}

/** A grade of the student (GET /api/student/grades). */
export interface HomeGrade {
  subjectCode: string;
  subjectName: string;
  assessmentType: string;
  score: number | null;
  maxScore: number;
  reason: string | null;
}

/** A published report card (GET /api/student/report-cards). */
export interface HomeReportCard {
  id: string;
  average: number | null;
  rankInClass: number | null;
}

/** The French mention of a score, and the colour of its label (tone class of the shared styles). */
export function mentionOf(score: number, maxScore: number): { label: string; tone: string } {
  const outOf20 = (score / maxScore) * 20;
  if (outOf20 >= 16) {
    return { label: 'Très bien', tone: 'tone-green' };
  }
  if (outOf20 >= 14) {
    return { label: 'Bien', tone: 'tone-green' };
  }
  if (outOf20 >= 12) {
    return { label: 'Assez bien', tone: 'tone-blue' };
  }
  if (outOf20 >= 10) {
    return { label: 'Passable', tone: 'tone-amber' };
  }
  return { label: 'Insuffisant', tone: 'tone-red' };
}

/** GET /api/me/academic-calendar: the year's semesters, exam sessions, vacations and days without classes. */
export interface AcademicCalendar {
  yearCode: string | null;
  startDate: string | null;
  endDate: string | null;
  events: CalendarEvent[];
}

export type CalendarKind = 'SEMESTER' | 'EXAMS' | 'VACATION' | 'PUBLIC_HOLIDAY' | 'OTHER';

export interface CalendarEvent {
  kind: CalendarKind;
  label: string;
  startDate: string;
  endDate: string;
}

export const CALENDAR_KIND: Record<CalendarKind, string> = {
  SEMESTER: 'Semestre',
  EXAMS: 'Examens',
  VACATION: 'Vacances',
  PUBLIC_HOLIDAY: 'Jour férié',
  OTHER: 'Fête',
};

/** Where an event sits on the year's line, in % of its width (clipped to the year). */
export function calendarBar(
  event: Pick<CalendarEvent, 'startDate' | 'endDate'>,
  yearStart: string,
  yearEnd: string,
): { left: number; width: number } {
  const day = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86_400_000;
  const total = day(yearEnd) - day(yearStart) + 1;
  const from = Math.max(day(event.startDate), day(yearStart)) - day(yearStart);
  const to = Math.min(day(event.endDate), day(yearEnd)) - day(yearStart) + 1;
  const left = Math.max(0, Math.min(100, (from / total) * 100));
  return { left, width: Math.max(0.6, Math.min(100 - left, ((to - from) / total) * 100)) };
}

/** The events not over yet (today or later), soonest first. */
export function comingEvents(events: CalendarEvent[], today: string, limit: number): CalendarEvent[] {
  return events
    .filter((e) => e.endDate >= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, limit);
}

/** Unjustified absences over the sessions held, in % (one decimal), with the worst level reached. */
export function absenceRate(statistics: HomeStatistic[]): {
  rate: number;
  absences: number;
  sessions: number;
  worst: 'OK' | 'AT_RISK' | 'CRITICAL';
} {
  const t = attendanceTotals(statistics);
  const rate = t.sessions === 0 ? 0 : Math.round((t.absences / t.sessions) * 1000) / 10;
  return { rate, absences: t.absences, sessions: t.sessions, worst: t.worst };
}
