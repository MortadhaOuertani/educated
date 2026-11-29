import { LocalizedText } from '@edu/core';

export interface Kinship {
  code: string;
  label: LocalizedText;
}

export interface Sanction {
  id: string;
  sanctionType: string;
  reason: string;
  incidentDate: string | null;
  startDate: string | null;
  endDate: string | null;
  notifyGuardians?: boolean;
}

/** GET /api/assiduite/students/{id}/absences */
export interface StudentAbsences {
  absences: {
    recordId: string;
    date: string;
    startTime: string;
    subjectName: string | null;
    status: 'ABSENT' | 'LATE';
    lateMinutes: number | null;
    justified: boolean;
  }[];
  statistics: {
    teachingAssignmentId: string;
    subjectName: string | null;
    sessions: number;
    unjustifiedAbsences: number;
    absencePercent: number;
    level: string;
  }[];
}

export const SANCTION_TYPE: Record<string, string> = {
  WARNING: 'Avertissement',
  BLAME: 'Blâme',
  TEMPORARY_EXCLUSION: 'Exclusion temporaire',
  DEFINITIVE_EXCLUSION: 'Exclusion définitive',
};

export const RISK_LEVEL: Record<string, { label: string; badge: string }> = {
  OK: { label: 'Normal', badge: 'badge-success' },
  AT_RISK: { label: 'À risque', badge: 'badge-warning' },
  CRITICAL: { label: 'Critique', badge: 'badge-danger' },
};
