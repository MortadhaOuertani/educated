import { Overtime, OvertimeBalance, OvertimeSemester } from '@edu/core';

/** The extra hours of the year (day and evening, every semester), shortfalls included. */
export function extraHours(o: Pick<Overtime, 'semesters'>): number {
  return round(o.semesters.reduce((sum, s) => sum + s.day.extra + s.evening.extra, 0));
}

/**
 * How a balance reads: "over" when more was done than due (extra hours, paid), "short" when less (shown, not
 * deducted), "even" otherwise.
 */
export function balanceTone(b: Pick<OvertimeBalance, 'extra'>): 'over' | 'short' | 'even' {
  return b.extra > 0 ? 'over' : b.extra < 0 ? 'short' : 'even';
}

/** Two letters for the avatar ("BEN SALAH Amira" gives "BA"). */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

/** Where a semester stands today: still to come, running, or over. */
export type SemesterState = 'future' | 'running' | 'done';

export function semesterState(s: Pick<OvertimeSemester, 'startDate' | 'endDate'>, today: string): SemesterState {
  return s.startDate > today ? 'future' : s.endDate >= today ? 'running' : 'done';
}

/**
 * The day hours beyond the charge that count as extra: a running semester's shortfall is not one yet (the teacher
 * still has weeks to teach), so it counts as none; a semester to come counts nothing.
 */
export function dayExtra(s: OvertimeSemester, today: string): number {
  const state = semesterState(s, today);
  if (state === 'future') {
    return 0;
  }
  return state === 'running' && s.day.extra < 0 ? 0 : s.day.extra;
}

/** The year's extra hours as the list shows them: day hours beyond the charge, and every evening hour. */
export function yearExtra(o: Pick<Overtime, 'semesters'>, today: string): number {
  return round(o.semesters.reduce((sum, s) => sum + dayExtra(s, today) + s.evening.extra, 0));
}

/** Where a teacher stands: beyond his charge (paid extra), short of it in a finished semester, or within it. */
export type Situation = 'over' | 'even' | 'short';

export function situationOf(o: Pick<Overtime, 'semesters' | 'supervision'>, today: string): Situation {
  const done = o.semesters.filter((s) => semesterState(s, today) === 'done');
  const yearOver = o.semesters.length > 0 && done.length === o.semesters.length;
  if (done.some((s) => s.day.extra < 0) || (yearOver && o.supervision.extra < 0)) {
    return 'short';
  }
  return yearExtra(o, today) > 0 || o.supervision.extra > 0 ? 'over' : 'even';
}

/** "12,5" from hours (one decimal at most, a decimal comma). */
export function hoursShort(h: number): string {
  return (Math.round(h * 10) / 10).toString().replace('.', ',');
}

/** "+12,5 h", "−4 h", "0 h". */
export function signedHours(h: number): string {
  return `${h > 0 ? '+' : h < 0 ? '−' : ''}${hoursShort(Math.abs(h))} h`;
}

/** The teachers' overtime as a spreadsheet (semicolons, decimal commas), for Excel. */
export function overtimeCsv(rows: Overtime[], today: string): string {
  const cell = (v: string | number | null) => {
    const text = typeof v === 'number' ? String(v).replace('.', ',') : (v ?? '');
    return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const semesters = rows[0]?.semesters ?? [];
  const head = [
    'Matricule',
    'Enseignant',
    'Grade',
    'Statut',
    ...semesters.flatMap((s) => [`${s.name} · jour fait`, `${s.name} · jour dû`, `${s.name} · soir`]),
    'Étudiants PFE',
    'Heures sup.',
    'Montant',
  ];
  const lines = rows.map((r) =>
    [
      r.employeeNumber,
      r.teacherName,
      r.gradeLabel,
      r.permanent ? 'Permanent' : 'Vacataire',
      ...r.semesters.flatMap((s) => [s.day.done, s.day.due, s.evening.done]),
      r.supervision.done,
      yearExtra(r, today),
      r.totalAmount.toFixed(3),
    ]
      .map(cell)
      .join(';'),
  );
  return [head.map(cell).join(';'), ...lines].join('\r\n');
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
