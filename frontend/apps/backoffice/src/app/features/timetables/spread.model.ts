import { SemesterWeek, Slot } from './timetables.model';

/** How often a subject is taught over the semester. */
export type Rhythm = 'WEEKLY' | 'FORTNIGHTLY' | 'WEEKLY_THEN_FORTNIGHTLY';

export const RHYTHM: Record<Rhythm, string> = {
  WEEKLY: 'Hebdomadaire',
  FORTNIGHTLY: 'Par quinzaine',
  WEEKLY_THEN_FORTNIGHTLY: 'Hebdomadaire en P1, par quinzaine en P2',
};

/** Week A = odd weeks of the semester (S1, S3…), week B = even weeks (S2, S4…). */
export type Parity = 'A' | 'B';

/** One subject of the draft (a teaching assignment) and how it is spread. */
export interface SpreadLine {
  assignmentId: string;
  subject: string;
  sessionType: string;
  teacher: string | null;
  /** Hours of its sessions in one week of the draft. */
  weeklyHours: number;
  plannedHours: number | null;
  rhythm: Rhythm;
  /** The rhythm worked out from its hours (shown when another one is chosen). */
  autoRhythm: Rhythm;
  parity: Parity | null;
  weeks: number[];
  /** Hours it gets once spread: weekly hours × its weeks. */
  totalHours: number;
}

export interface SpreadAssignment {
  id: string;
  subjectName: { fr: string | null };
  sessionType: string;
  teacherName: string | null;
  plannedHours?: number | null;
  rhythm?: string | null;
}

/** Hours between "08:45" and "10:15" (1.5). */
export function hoursOf(slot: Pick<Slot, 'startTime' | 'endTime'>): number {
  const minutes = (time: string) => {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
  };
  return (minutes(slot.endTime) - minutes(slot.startTime)) / 60;
}

/**
 * The rhythm a subject's hours call for, over a semester of `weeks` weeks: 42 h at 3 h a week is weekly (14 weeks),
 * 31 h 30 is weekly in P1 then fortnightly (7 + 3.5 weeks), 21 h is fortnightly (7 weeks).
 */
export function autoRhythm(plannedHours: number | null, weeklyHours: number, weeks = 14): Rhythm {
  if (!plannedHours || weeklyHours <= 0) {
    return 'WEEKLY';
  }
  const weeksNeeded = plannedHours / weeklyHours;
  if (weeksNeeded >= weeks * 0.9) {
    return 'WEEKLY';
  }
  return weeksNeeded > weeks / 2 + 1 ? 'WEEKLY_THEN_FORTNIGHTLY' : 'FORTNIGHTLY';
}

/** The weeks a rhythm gives among the chosen weeks (P1 alone or the whole semester). */
export function weeksFor(rhythm: Rhythm, weeks: SemesterWeek[], parity: Parity | null): number[] {
  const onParity = (w: SemesterWeek) => (parity === 'B' ? w.number % 2 === 0 : w.number % 2 === 1);
  return weeks
    .filter((w) =>
      rhythm === 'WEEKLY' ? true : rhythm === 'FORTNIGHTLY' ? onParity(w) : w.part === 'P1' || onParity(w),
    )
    .map((w) => w.number);
}

const overlap = (a: Slot, b: Slot) => a.dayOfWeek === b.dayOfWeek && a.startTime < b.endTime && b.startTime < a.endTime;

/**
 * Spreads a draft over the chosen weeks: each subject gets its rhythm (chosen, else its own, else from its hours),
 * and the fortnightly subjects sharing a time get opposite weeks (A / B).
 */
export function spreadDraft(
  slots: Slot[],
  assignments: SpreadAssignment[],
  plannedHours: Record<string, number | null>,
  weeks: SemesterWeek[],
  chosen: Record<string, Rhythm> = {},
): SpreadLine[] {
  const byAssignment = new Map<string, Slot[]>();
  slots.forEach((s) =>
    byAssignment.set(s.teachingAssignmentId, [...(byAssignment.get(s.teachingAssignmentId) ?? []), s]),
  );
  const semesterWeeks = new Set(weeks.map((w) => w.part)).size > 1 ? weeks.length : weeks.length * 2;
  const lines: SpreadLine[] = [];
  for (const [assignmentId, mine] of byAssignment) {
    const a = assignments.find((x) => x.id === assignmentId);
    const weeklyHours = mine.reduce((sum, s) => sum + hoursOf(s), 0);
    const planned = plannedHours[assignmentId] ?? a?.plannedHours ?? null;
    const auto = autoRhythm(planned, weeklyHours, semesterWeeks);
    const rhythm = chosen[assignmentId] ?? (a?.rhythm as Rhythm | undefined) ?? auto;
    // A: unless a fortnightly subject already in week A sits at the same time.
    let parity: Parity | null = null;
    if (rhythm !== 'WEEKLY') {
      const taken = lines.some(
        (l) =>
          l.parity === 'A' &&
          (byAssignment.get(l.assignmentId) ?? []).some((other) => mine.some((s) => overlap(s, other))),
      );
      parity = taken ? 'B' : 'A';
    }
    const spread = weeksFor(rhythm, weeks, parity);
    lines.push({
      assignmentId,
      subject: a?.subjectName.fr ?? mine[0].subjectName,
      sessionType: a?.sessionType ?? '',
      teacher: a?.teacherName ?? mine[0].teacherName,
      weeklyHours,
      plannedHours: planned,
      rhythm,
      autoRhythm: auto,
      parity,
      weeks: spread,
      totalHours: weeklyHours * spread.length,
    });
  }
  return lines.sort((x, y) => x.subject.localeCompare(y.subject));
}

/**
 * The times of a session dropped at `start`: the standard time slot it falls in (S1 08:30–10:00…), else 1 h 30
 * from the drop.
 */
export function droppedTimes(
  start: string,
  timeSlots: { startTime: string; endTime: string }[],
): { startTime: string; endTime: string } {
  const hhmm = (t: string) => t.slice(0, 5);
  const slot = timeSlots.find((s) => hhmm(s.startTime) <= start && start < hhmm(s.endTime));
  if (slot) {
    return { startTime: hhmm(slot.startTime), endTime: hhmm(slot.endTime) };
  }
  const [h, m] = start.split(':').map(Number);
  const end = h * 60 + m + 90;
  return {
    startTime: start,
    endTime: `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`,
  };
}
