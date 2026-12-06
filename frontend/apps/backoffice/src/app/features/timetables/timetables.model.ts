import { CalendarEvent, CalendarTone } from '@edu/ui';

export interface Slot {
  id: string;
  teachingAssignmentId: string;
  roomId: string | null;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  subjectName: string;
  teacherName: string | null;
  roomCode: string | null;
  weekPattern: string;
  /** The semester weeks the slot is limited to; empty = every week. */
  weeks: number[];
}

export interface Timetable {
  id: string;
  name: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  versionNumber: number;
  schoolClassId: string;
  academicPeriodId: string;
  validFrom: string;
  validTo: string;
  slots: Slot[];
  /** The days it already has sessions on (published). */
  sessionDates?: string[];
}

export interface Session {
  id: string;
  teacherId: string | null;
  schoolClassId: string;
  subjectCode: string | null;
  roomId: string | null;
  classCode: string | null;
  date: string;
  startTime: string;
  endTime: string;
  subjectName: string;
  teacherName: string;
  roomCode: string | null;
  status: string;
  makeUp: boolean;
  cancellationReason: string | null;
  /** The timetable slot the session comes from (null for a make-up). */
  slotId?: string | null;
}

/** A standard time slot (GET /api/emploidutemps/time-slots). */
export interface TimeSlot {
  id: string;
  code: string;
  startTime: string;
  endTime: string;
  /** DAY or EVENING (cours du soir). */
  type?: string;
}

/** A subject taught to the class (GET /api/pedagogie/assignments?schoolClassId=). */
/** GET /api/emploidutemps/hour-volumes: the hours of a teaching assignment, planned and already scheduled. */
export interface HourVolume {
  teachingAssignmentId: string;
  plannedHours: number | null;
  scheduledHours: number;
  remainingHours: number | null;
}

export interface ClassAssignment {
  id: string;
  subjectId: string;
  teacherId: string | null;
  subjectName: { fr: string | null };
  sessionType: string;
  teacherName: string | null;
  plannedHours?: number | null;
  /** WEEKLY, FORTNIGHTLY or WEEKLY_THEN_FORTNIGHTLY, as set on the subject of the unit (empty = from its hours). */
  rhythm?: string | null;
}

export interface LevelOption {
  id: string;
  code: string;
}

export interface SubjectOption {
  id: string;
  code: string;
  name: { fr: string | null };
}

export interface TeacherOption {
  id: string;
  person: { firstName: string | null; lastName: string | null };
}

export interface RoomOption {
  id: string;
  code: string;
}

export const DAYS: Record<string, string> = {
  MONDAY: 'Lundi',
  TUESDAY: 'Mardi',
  WEDNESDAY: 'Mercredi',
  THURSDAY: 'Jeudi',
  FRIDAY: 'Vendredi',
  SATURDAY: 'Samedi',
  SUNDAY: 'Dimanche',
};

export const WEEK_PATTERN: Record<string, string> = {
  EVERY_WEEK: 'Chaque semaine',
  ODD_WEEKS: 'Semaines impaires',
  EVEN_WEEKS: 'Semaines paires',
};

const DAY_ORDER = Object.keys(DAYS);

/** Slots in the order of the week, then by start time. */
export function sortSlots(slots: Slot[]): Slot[] {
  return [...slots].sort(
    (a, b) => DAY_ORDER.indexOf(a.dayOfWeek) - DAY_ORDER.indexOf(b.dayOfWeek) || a.startTime.localeCompare(b.startTime),
  );
}

/** What the status chips filter on: the session's state, or "a make-up" whatever its state. */
export type SessionState = 'SCHEDULED' | 'DONE' | 'TEACHER_ABSENT' | 'CANCELLED' | 'MAKE_UP';

export const SESSION_STATE: Record<SessionState, string> = {
  SCHEDULED: 'Prévue',
  DONE: 'Effectuée',
  TEACHER_ABSENT: 'Enseignant absent',
  CANCELLED: 'Annulée',
  MAKE_UP: 'Rattrapage',
};

/** The filters above the calendar: dates (both optional, inclusive) and the states kept (none = all). */
export interface SessionFilter {
  from: string;
  to: string;
  states: SessionState[];
}

/** Whether a session has one of the states (a make-up counts as MAKE_UP and as its own status). */
export function hasState(s: Session, states: SessionState[]): boolean {
  return states.length === 0 || states.includes(s.status as SessionState) || (s.makeUp && states.includes('MAKE_UP'));
}

export function filterSessions(sessions: Session[], f: SessionFilter): Session[] {
  return sessions.filter((s) => (!f.from || s.date >= f.from) && (!f.to || s.date <= f.to) && hasState(s, f.states));
}

/** The tone of a session in the calendar: grey cancelled, red teacher absent, violet make-up, green done, blue planned. */
export function toneOf(s: Session): CalendarTone {
  if (s.status === 'CANCELLED') return 'cancelled';
  if (s.status === 'TEACHER_ABSENT') return 'red';
  if (s.makeUp) return 'violet';
  return s.status === 'DONE' ? 'green' : 'blue';
}

/**
 * A session in the calendar: the subject on the first line, then the room and the other side (the teacher when a
 * class is shown, the class when a teacher is shown). The calendar keeps the line break (white-space: pre-line).
 */
export function toEvent(s: Session, by: 'class' | 'teacher'): CalendarEvent {
  const other = by === 'class' ? s.teacherName : s.classCode;
  return {
    id: s.id,
    title: `${s.subjectName}
${[s.roomCode ? `Salle ${s.roomCode}` : 'Salle à définir', other].filter(Boolean).join(' · ')}`,
    date: s.date,
    startTime: s.startTime,
    endTime: s.endTime,
    tone: toneOf(s),
  };
}

/** A period without classes of the university calendar (GET /api/emploidutemps/calendar-closures). */
export interface Closure {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
}

/** Every day from start to end, both included, as ISO dates ("2026-12-25"). */
export function daysOf(start: string, end: string): string[] {
  const days: string[] = [];
  const day = new Date(`${start}T00:00:00Z`);
  for (let iso = start; iso <= end; iso = day.toISOString().slice(0, 10)) {
    days.push(iso);
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return days;
}

const WEEK_DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

/** "MONDAY" for "2026-11-23". */
export function dayOfWeek(date: string): string {
  return WEEK_DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
}

/** The ISO week number of a day, as the backend counts it for odd and even weeks. */
export function isoWeek(date: string): number {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/** Whether a weekly slot takes place on a day (EVERY_WEEK, ODD_WEEKS, EVEN_WEEKS). */
export function takesPlace(pattern: string, date: string): boolean {
  const week = isoWeek(date);
  return pattern === 'ODD_WEEKS' ? week % 2 === 1 : pattern === 'EVEN_WEEKS' ? week % 2 === 0 : true;
}

/**
 * The slots of a draft timetable as dashed events on the shown days, inside the timetable's calendar: what the
 * timetable will create once published. Their id is "slot:<slot id>:<day>".
 */
export function draftEvents(
  timetable: Timetable,
  shownDays: string[],
  weekOf: (day: string) => number | null = () => null,
): CalendarEvent[] {
  return shownDays
    .filter((day) => day >= timetable.validFrom && day <= timetable.validTo)
    .flatMap((day) =>
      timetable.slots
        .filter(
          (slot) =>
            slot.dayOfWeek === dayOfWeek(day) &&
            takesPlace(slot.weekPattern, day) &&
            (!slot.weeks?.length || slot.weeks.includes(weekOf(day) ?? -1)),
        )
        .map((slot) => ({
          id: `slot:${slot.id}:${day}`,
          title: `${slot.subjectName}
${[slot.roomCode ? `Salle ${slot.roomCode}` : 'Salle à définir', slot.teacherName].filter(Boolean).join(' · ')}`,
          date: day,
          startTime: slot.startTime,
          endTime: slot.endTime,
          tone: 'amber' as const,
          draft: true,
        })),
    );
}

/** The filters of the "Filtre" section; empty values keep everything. */
export interface SessionCriteria {
  levelId: string;
  classId: string;
  teacherId: string;
  subjectCode: string;
  roomId: string;
}

/** Whether a session matches the criteria; the level is read from the class (levelOf: class id -> level id). */
export function matches(s: Session, c: SessionCriteria, levelOf: Record<string, string>): boolean {
  return (
    (!c.levelId || levelOf[s.schoolClassId] === c.levelId) &&
    (!c.classId || s.schoolClassId === c.classId) &&
    (!c.teacherId || s.teacherId === c.teacherId) &&
    (!c.subjectCode || s.subjectCode === c.subjectCode) &&
    (!c.roomId || s.roomId === c.roomId)
  );
}

/** One week of the semester, to pick when publishing. */
export interface SemesterWeek {
  number: number;
  part: string;
  /** Monday and Sunday, ISO. */
  start: string;
  end: string;
  /** Whether the week touches the timetable's calendar (otherwise publishing it creates nothing). */
  inCalendar: boolean;
}

function plusDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The weeks of the semester's parts (P1, P2), numbered like the backend, with their dates. */
export function weeksOf(
  parts: { code: string; firstWeek: number; lastWeek: number; startDate: string }[],
  validFrom: string,
  validTo: string,
): SemesterWeek[] {
  return parts.flatMap((p) =>
    Array.from({ length: p.lastWeek - p.firstWeek + 1 }, (_, i) => {
      const start = plusDays(p.startDate, i * 7);
      const end = plusDays(start, 6);
      return { number: p.firstWeek + i, part: p.code, start, end, inCalendar: end >= validFrom && start <= validTo };
    }),
  );
}

/** The semester week number of a day, or null outside the semester. */
export function weekNumberOf(weeks: SemesterWeek[], day: string): number | null {
  return weeks.find((w) => w.start <= day && day <= w.end)?.number ?? null;
}

/** "S3, S4, S7" — or "Tout le semestre" when the slot has no limit. */
export function weeksLabel(weeks: number[]): string {
  return weeks.length ? weeks.map((w) => `S${w}`).join(', ') : 'Tout le semestre';
}

/** The semester weeks a timetable's slots fall in: their own weeks, or every week of the calendar their rhythm keeps. */
export function plannedWeeks(timetable: Timetable, weeks: SemesterWeek[]): Set<number> {
  const planned = new Set<number>();
  for (const slot of timetable.slots) {
    for (const w of weeks) {
      const inSlot = slot.weeks.length
        ? slot.weeks.includes(w.number)
        : w.inCalendar && takesPlace(slot.weekPattern, w.start);
      if (inSlot) {
        planned.add(w.number);
      }
    }
  }
  return planned;
}

/** The semester weeks that already have sessions (published). */
export function publishedWeeks(dates: string[], weeks: SemesterWeek[]): Set<number> {
  return new Set(dates.map((d) => weekNumberOf(weeks, d)).filter((n): n is number => n !== null));
}

const MONTHS = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];

/** The months above the week strip, each spanning its weeks (a week counts in the month of its Thursday). */
export function monthsOf(weeks: SemesterWeek[]): { label: string; span: number }[] {
  const months: { label: string; span: number }[] = [];
  for (const w of weeks) {
    const thursday = new Date(`${w.start}T00:00:00Z`);
    thursday.setUTCDate(thursday.getUTCDate() + 3);
    const label = MONTHS[thursday.getUTCMonth()];
    const last = months[months.length - 1];
    if (last && last.label === label) {
      last.span++;
    } else {
      months.push({ label, span: 1 });
    }
  }
  return months;
}

/** "19h30" from hours (19.5). */
export function hoursText(hours: number): string {
  const whole = Math.floor(hours);
  const minutes = Math.round((hours - whole) * 60);
  return `${whole}h${String(minutes).padStart(2, '0')}`;
}

/** What the super admin is told before deleting a timetable with all its sessions. */
export function deleteEverythingMessage(name: string): string {
  return (
    `La version « ${name} » sera supprimée avec toutes ses séances, y compris les séances passées. ` +
    'Leurs feuilles d’appel (absences des étudiants), la présence des enseignants, le cahier de textes, ' +
    'les devoirs et les rattrapages liés seront supprimés aussi, et ces heures ne compteront plus dans les ' +
    'honoraires non encore payés. Cette action est définitive.'
  );
}
