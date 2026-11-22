import { Tile, tilesForCounts } from '@edu/ui';

export interface AbsenceLine {
  recordId: string;
  date: string;
  startTime: string;
  subjectName: string;
  status: 'ABSENT' | 'LATE';
  lateMinutes: number | null;
  justified: boolean;
}

export interface Statistic {
  teachingAssignmentId: string;
  subjectName: string;
  sessions: number;
  unjustifiedAbsences: number;
  absencePercent: number;
  level: 'OK' | 'AT_RISK' | 'CRITICAL';
}

export interface AbsenceRequest {
  id: string;
  fromDateTime: string;
  toDateTime: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
}

/** Badge of the absence rate: at risk from 10 %, critical from 25 % (the establishment's policy). */
export const ABSENCE_LEVEL: Record<Statistic['level'], { label: string; badge: string }> = {
  OK: { label: 'Normal', badge: 'badge-success' },
  AT_RISK: { label: 'À risque', badge: 'badge-warning' },
  CRITICAL: { label: 'Critique', badge: 'badge-danger' },
};

export const REQUEST_STATUS: Record<AbsenceRequest['status'], string> = {
  PENDING: 'En attente',
  APPROVED: 'Acceptée',
  REJECTED: 'Refusée',
};

/** A ticket the student shows to get into class (GET /api/student/entry-tickets). */
export interface EntryTicket {
  id: string;
  reason: string;
  validForDate: string;
  note: string | null;
}

export const TICKET_REASON: Record<string, string> = {
  LATE_ARRIVAL: 'Retard',
  AFTER_ABSENCE: 'Retour après absence',
  OTHER: 'Autre',
};

/** One tile per session of the subject: the unjustified absences in red, the other sessions in green. */
export function subjectTiles(statistic: Statistic): Tile[] {
  return tilesForCounts(statistic.sessions, statistic.unjustifiedAbsences, 0, {
    ok: 'Séance suivie ou absence justifiée',
    warn: '',
    bad: 'Absence non justifiée',
    info: '',
    empty: '',
  });
}
