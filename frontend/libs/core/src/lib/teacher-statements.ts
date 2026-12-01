/**
 * États de réalisation (a teacher's month of work) and heures supplémentaires, shared by the back office and the
 * teacher portal. Months are written "2026-10".
 */

/** OPEN: waiting for the teacher; CLAIMED: he flagged lines; TEACHER_APPROVED: he validated it; APPROVED: paid. */
export type StatementStatus = 'OPEN' | 'CLAIMED' | 'TEACHER_APPROVED' | 'APPROVED';

/** Each state with its label, a short one for small places (a month tile) and its badge. */
export const STATEMENT_STATUS: Record<StatementStatus, { label: string; short: string; badge: string }> = {
  OPEN: { label: "En attente de l'enseignant", short: 'À vérifier', badge: 'badge-info' },
  CLAIMED: { label: 'Réclamation', short: 'Réclamation', badge: 'badge-danger' },
  TEACHER_APPROVED: { label: "Validé par l'enseignant", short: 'Validé', badge: 'badge-warning' },
  APPROVED: { label: 'Approuvé', short: 'Approuvé', badge: 'badge-success' },
};

/** Where a month's work is in the semester sheets: PAID, or IN_SHEET (in a sheet, still to pay). */
export type StatementPayment = 'PAID' | 'IN_SHEET';

/** A teacher's presence at a session. */
export const PRESENCE: Record<string, string> = {
  PRESENT: 'Présent',
  ABSENT: 'Absent',
  REPLACED: 'Remplacé',
};

export const JURY_SEAT: Record<string, string> = {
  PRESIDENT: 'Président du jury',
  MEMBER: 'Membre du jury',
  REPORTER: 'Rapporteur',
};

export interface StatementFigure {
  count: number;
  amount: number;
}

export interface StatementSession {
  sessionId: string;
  date: string;
  startTime: string;
  endTime: string;
  subject: string | null;
  classCode: string | null;
  callOpenedAt: string | null;
  callConfirmedAt: string | null;
  presence: string | null;
  absenceType: string | null;
  recordedMinutes: number | null;
  countedMinutes: number | null;
  corrected: boolean;
  hoursValidated: boolean;
  rate: number | null;
  payNote: string | null;
  amount: number | null;
  claimComment: string | null;
  /** Starts at or after the first evening time slot. */
  evening: boolean;
}

export interface StatementInvigilation {
  invigilationId: string;
  date: string;
  startTime: string | null;
  endTime: string | null;
  subject: string | null;
  recordedMinutes: number | null;
  countedMinutes: number | null;
  corrected: boolean;
  rate: number | null;
  payNote: string | null;
  amount: number | null;
  claimComment: string | null;
}

export interface StatementSupervision {
  internshipId: string;
  title: string | null;
  studentName: string | null;
  startDate: string | null;
  endDate: string | null;
  approvedOn: string;
  rate: number | null;
  amount: number;
  payNote: string | null;
}

export interface StatementDefense {
  defenseId: string;
  title: string | null;
  date: string;
  startTime: string | null;
  role: string;
  rate: number | null;
  amount: number;
  payNote: string | null;
}

/** A teacher's month (GET /finances/statements/{teacherId}/{month} or /teacher/statements/{month}). */
export interface Statement {
  id: string | null;
  recordNumber: number | null;
  teacherId: string;
  teacherName: string;
  employeeNumber: string | null;
  gradeLabel: string | null;
  permanent: boolean;
  /** The Monday a vacataire's permanent contract started: his work before it is paid as a vacataire's. */
  permanentSince: string | null;
  /** A permanent teacher's day hours per semester (his charge, in his salary), and those taught by the month's end. */
  /** Less than the grade's hours when he became permanent during the semester (prorated by the weeks left). */
  chargeHours: number | null;
  chargeDone: number;
  year: number;
  month: number;
  status: StatementStatus;
  teacherComment: string | null;
  directionComment: string | null;
  teacherApprovedAt: string | null;
  directionApprovedAt: string | null;
  /** A reminder to approve sent and not read by the teacher yet: no new reminder until he reads it. */
  reminderSentAt: string | null;
  inPaidSheet: boolean;
  plannedSessions: number;
  absences: number;
  collectiveAbsences: number;
  countedHours: number;
  teachingAmount: number;
  plannedInvigilations: number;
  invigilationHours: number;
  invigilationAmount: number;
  meetingsTracked: boolean;
  supervision: StatementFigure;
  juryMember: StatementFigure;
  juryPresident: StatementFigure;
  reporter: StatementFigure;
  totalAmount: number;
  claims: number;
  sessions: StatementSession[];
  invigilations: StatementInvigilation[];
  supervisions: StatementSupervision[];
  defenses: StatementDefense[];
}

/**
 * A teacher's month in short (a row of the list of a month, GET /finances/statements?month=, or of a teacher's
 * months, GET /finances/statements/{teacherId} and /teacher/statements, newest first).
 */
export interface StatementSummary {
  teacherId: string;
  teacherName: string;
  employeeNumber: string | null;
  gradeLabel: string | null;
  permanent: boolean;
  year: number;
  month: number;
  status: StatementStatus;
  teachingAmount: number;
  invigilationAmount: number;
  internshipAmount: number;
  totalAmount: number;
  plannedSessions: number;
  claims: number;
  teacherApprovedAt: string | null;
  directionApprovedAt: string | null;
  /** In a semester sheet: PAID (on paidAt) or IN_SHEET (to pay); null while in no sheet. */
  payment: StatementPayment | null;
  paidAt: string | null;
  /** What the paid sheets gave for the month's work. */
  paidAmount: number;
  /** Validated teaching hours, and the month's invigilations, PFE students approved and jury seats. */
  countedHours: number;
  invigilations: number;
  pfeStudents: number;
  juries: number;
  /** Teaching hours paid (for a permanent teacher, beyond his charge and in the evening) and hours watched. */
  paidHours: number;
  invigilationHours: number;
  /** The internship amount split: PFE students supervised, jury seats (president, member, reporter). */
  supervisionAmount: number;
  presidentAmount: number;
  memberAmount: number;
  reporterAmount: number;
  presidents: number;
  members: number;
  reporters: number;
  /** What the teacher wrote when he claimed, and the reminder he has not read yet. */
  claimComment: string | null;
  reminderSentAt: string | null;
}

/**
 * Where a month stands for payment: paid on a day, to pay (in the semester sheet), paid at the end of the semester
 * (approved, no sheet yet), or not approved yet.
 */
export function paymentOf(s: Pick<StatementSummary, 'status' | 'payment' | 'paidAt'>): {
  label: string;
  badge: string;
} {
  if (s.payment === 'PAID') {
    return {
      label: s.paidAt ? `Payé le ${new Date(s.paidAt).toLocaleDateString('fr-FR')}` : 'Payé',
      badge: 'badge-success',
    };
  }
  if (s.payment === 'IN_SHEET') {
    return { label: 'À payer', badge: 'badge-warning' };
  }
  return s.status === 'APPROVED'
    ? { label: 'Payé en fin de semestre', badge: 'badge-info' }
    : { label: 'Pas encore approuvé', badge: '' };
}

/** Hours (or students) done against due, the difference, the price and the amount of the extra (never below 0). */
export interface OvertimeBalance {
  done: number;
  due: number;
  extra: number;
  rate: number | null;
  amount: number;
}

export interface OvertimeSemester {
  periodId: string;
  name: string;
  startDate: string;
  endDate: string;
  day: OvertimeBalance;
  evening: OvertimeBalance;
}

/** A teacher's heures supplémentaires for the current year (GET /finances/overtime[/{teacherId}]). */
export interface Overtime {
  teacherId: string;
  teacherName: string;
  employeeNumber: string | null;
  gradeLabel: string | null;
  permanent: boolean;
  yearCode: string | null;
  semesters: OvertimeSemester[];
  supervision: OvertimeBalance;
  dayAmount: number;
  eveningAmount: number;
  supervisionAmount: number;
  totalAmount: number;
}

/** "2026-10" for a year and a month. */
export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

/** The month before or after ("2026-01" and -1 give "2025-12"). */
export function shiftMonth(key: string, by: number): string {
  const [year, month] = key.split('-').map(Number);
  const index = year * 12 + (month - 1) + by;
  return monthKey(Math.floor(index / 12), (index % 12) + 1);
}

/** Whether a month has started: a month still to come holds no work to check or approve yet. */
export function monthStarted(key: string, today = new Date()): boolean {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month - 1, 1) <= today;
}

/**
 * The six months of the pay semester holding a month: September to February (Semestre 1), or March to August
 * (Semestre 2). Honoraires are paid by semester, from the months approved in it.
 */
export function semesterMonths(key: string): string[] {
  const [year, month] = key.split('-').map(Number);
  const first = month >= 9 ? monthKey(year, 9) : month <= 2 ? monthKey(year - 1, 9) : monthKey(year, 3);
  return [0, 1, 2, 3, 4, 5].map((i) => shiftMonth(first, i));
}

/**
 * The months an academic semester pays, from the month it ends in: a Semestre 1 ending in January pays from
 * 1 September to the end of February, a Semestre 2 ending in July from 1 March to 31 August.
 */
export function paidPeriod<T extends { startDate: string; endDate: string }>(period: T): T {
  const months = semesterMonths(period.endDate.slice(0, 7));
  const [year, month] = months[5].split('-').map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  return { ...period, startDate: `${months[0]}-01`, endDate: `${months[5]}-${String(lastDay).padStart(2, '0')}` };
}

/** "Semestre 1 · 2026-2027" for a month from September 2026 to February 2027, "Semestre 2 · 2026-2027" after. */
export function semesterName(key: string): string {
  const [year, month] = semesterMonths(key)[0].split('-').map(Number);
  return month === 9 ? `Semestre 1 · ${year}-${year + 1}` : `Semestre 2 · ${year - 1}-${year}`;
}

/** "nov." for "2026-11". */
export function shortMonthName(key: string): string {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('fr-FR', { month: 'short' });
}

/** "octobre 2026". */
export function monthName(key: string): string {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
}

/** The months from one day to another, as keys ("2026-09" to "2027-06" for a year). */
export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  let key = from.slice(0, 7);
  const last = to.slice(0, 7);
  while (key <= last) {
    months.push(key);
    key = shiftMonth(key, 1);
  }
  return months;
}

/** A semester of the teacher's history: its months (newest first), what they are worth and what is paid. */
export interface SemesterHistory {
  name: string;
  months: StatementSummary[];
  total: number;
  paid: number;
}

/** His months grouped by pay semester (September to February, March to August), newest semester first. */
export function bySemester(months: StatementSummary[]): SemesterHistory[] {
  const semesters: SemesterHistory[] = [];
  for (const m of months) {
    const name = semesterName(monthKey(m.year, m.month));
    let semester = semesters.find((s) => s.name === name);
    if (!semester) {
      semester = { name, months: [], total: 0, paid: 0 };
      semesters.push(semester);
    }
    semester.months.push(m);
    semester.total = roundAmount(semester.total + m.totalAmount);
    semester.paid = roundAmount(semester.paid + m.paidAmount);
  }
  return semesters;
}

/** "sept. 2026 → févr. 2027" for the semester holding a month. */
export function semesterRange(key: string): string {
  const months = semesterMonths(key);
  const short = (k: string) => {
    const [y, m] = k.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' });
  };
  return `${short(months[0])} → ${short(months[5])}`;
}

/** Minutes as hours and minutes ("90" gives "1 h 30"). */
export function minutesText(minutes: number | null): string {
  if (minutes === null) {
    return '—';
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}

/** An amount rounded to the millime. */
function roundAmount(n: number): number {
  return Math.round(n * 1000) / 1000;
}
