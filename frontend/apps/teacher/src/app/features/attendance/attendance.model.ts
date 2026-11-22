import { Tile } from '@edu/ui';

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE';

export interface CallRecord {
  studentId: string;
  matricule: string | null;
  fullName: string | null;
  status: AttendanceStatus;
  lateMinutes: number | null;
}

export interface Sheet {
  sessionId: string;
  date: string;
  startTime: string;
  endTime: string;
  subjectName: string;
  status: 'DRAFT' | 'CONFIRMED' | 'LOCKED';
  editableUntil: string | null;
  editable: boolean;
  records: CallRecord[];
}

/** How many students are present, absent and late (shown above the list). */
export function countByStatus(records: CallRecord[]): Record<AttendanceStatus, number> {
  const counts: Record<AttendanceStatus, number> = {
    PRESENT: 0,
    ABSENT: 0,
    LATE: 0,
  };
  for (const record of records) {
    counts[record.status]++;
  }
  return counts;
}

/** One tile per student, in the order of the list: present green, absent red, late amber. */
export function callTiles(records: CallRecord[]): Tile[] {
  return records.map((r) => ({
    state: r.status === 'PRESENT' ? 'ok' : r.status === 'ABSENT' ? 'bad' : 'warn',
    label: `${r.fullName ?? ''} : ${r.status === 'PRESENT' ? 'présent' : r.status === 'ABSENT' ? 'absent' : 'en retard'}`,
  }));
}
