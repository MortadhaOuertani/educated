export interface Slot {
  id: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  subjectName: string;
  teacherName: string | null;
  roomCode: string | null;
  weekPattern: string;
}

export interface Timetable {
  id: string;
  name: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  versionNumber: number;
  academicPeriodId: string;
  slots: Slot[];
}

export interface Session {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  subjectName: string;
  teacherName: string;
  roomCode: string | null;
  status: string;
  makeUp: boolean;
  cancellationReason: string | null;
}

/** A standard time slot (GET /api/emploidutemps/time-slots). */
export interface TimeSlot {
  id: string;
  code: string;
  startTime: string;
  endTime: string;
}

/** A subject taught to the class (GET /api/pedagogie/assignments?schoolClassId=). */
export interface ClassAssignment {
  id: string;
  subjectName: { fr: string | null };
  sessionType: string;
  teacherName: string | null;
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
    (a, b) =>
      DAY_ORDER.indexOf(a.dayOfWeek) - DAY_ORDER.indexOf(b.dayOfWeek) || a.startTime.localeCompare(b.startTime),
  );
}
