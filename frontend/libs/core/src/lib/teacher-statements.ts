/**
 * États de réalisation (a teacher's month of work) and heures supplémentaires, shared by the back office and the
 * teacher portal. Months are written "2026-10".
 */

/** OPEN: waiting for the teacher; CLAIMED: he flagged lines; TEACHER_APPROVED: he validated it; APPROVED: paid. */
export type StatementStatus = 'OPEN' | 'CLAIMED' | 'TEACHER_APPROVED' | 'APPROVED';

export const STATEMENT_STATUS: Record<StatementStatus, { label: string; badge: string }> = {
  OPEN: { label: "En attente de l'enseignant", badge: 'badge-info' },
  CLAIMED: { label: 'Réclamation', badge: 'badge-danger' },
  TEACHER_APPROVED: { label: "Validé par l'enseignant", badge: 'badge-warning' },
  APPROVED: { label: 'Approuvé', badge: 'badge-success' },
};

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

/** A teacher's row in the list of a month. */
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

/** Minutes as hours and minutes ("90" gives "1 h 30"). */
export function minutesText(minutes: number | null): string {
  if (minutes === null) {
    return '—';
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}
