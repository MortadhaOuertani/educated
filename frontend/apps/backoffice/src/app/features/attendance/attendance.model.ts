export interface AbsenceRequest {
  id: string;
  matricule: string | null;
  fullName: string | null;
  fromDateTime: string;
  toDateTime: string;
  reason: string;
  hasProof: boolean;
  status: string;
  createdAt: string;
}

export interface Policy {
  atRiskPercent: number;
  criticalPercent: number;
  callDeadlineMinutes: number;
  editWindowHours: number;
}

export interface DaySession {
  id: string;
  startTime: string;
  endTime: string;
  subjectName: string;
  teacherName: string | null;
  status: string;
}

export type CallStatus = 'PRESENT' | 'ABSENT' | 'LATE';

export interface SheetRecord {
  studentId: string;
  matricule: string | null;
  fullName: string | null;
  status: CallStatus;
  lateMinutes: number | null;
  justified: boolean;
}

/** A call sheet (GET /api/assiduite/sessions/{id}/attendance). */
export interface Sheet {
  sessionId: string;
  date: string;
  startTime: string;
  subjectName: string;
  status: 'DRAFT' | 'CONFIRMED' | 'LOCKED';
  editable: boolean;
  records: SheetRecord[];
}

export interface TeacherHours {
  id: string;
  sessionDate: string;
  weekNumber: number;
  hours: number;
  validated: boolean;
}

export interface TeacherOption {
  id: string;
  person: { firstName: string | null; lastName: string | null };
}

export const SHEET_STATUS: Record<string, string> = {
  DRAFT: 'Non confirmé',
  CONFIRMED: 'Confirmé',
  LOCKED: 'Verrouillé',
};

/** Total of the hours that are not validated yet. */
export function hoursToValidate(lines: TeacherHours[]): number {
  return lines.filter((l) => !l.validated).reduce((sum, l) => sum + Number(l.hours), 0);
}
