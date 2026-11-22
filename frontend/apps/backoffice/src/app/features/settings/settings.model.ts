import { LocalizedText } from '@edu/core';

export interface Cycle {
  id: string;
  code: string;
  name: LocalizedText;
  durationYears: number | null;
}

export interface Program {
  id: string;
  code: string;
  name: LocalizedText;
  diplomaTitle: string | null;
  active: boolean;
}

export interface StudyLevel {
  id: string;
  code: string;
  name: LocalizedText;
  yearOfStudy: number;
  rhythm: string;
  programId: string;
  cycleId: string;
}

export interface Room {
  id: string;
  code: string;
  name: string | null;
  capacity: number | null;
  roomType: string;
}

export const RHYTHM: Record<string, string> = {
  DAY: 'Cours du jour',
  EVENING: 'Cours du soir',
  OTHER: 'Autre',
};

export const ROOM_TYPE: Record<string, string> = {
  CLASSROOM: 'Salle de cours',
  LAB: 'Laboratoire',
  AMPHITHEATRE: 'Amphithéâtre',
  MEETING_ROOM: 'Salle de réunion',
  OTHER: 'Autre',
};

export const YEAR_STATUS: Record<string, { label: string; badge: string }> = {
  PLANNED: { label: 'Préparée', badge: 'badge-info' },
  OPEN: { label: 'En cours', badge: 'badge-success' },
  CLOSED: { label: 'Clôturée', badge: 'badge-warning' },
};

export interface NewPeriod {
  code: string;
  name: string;
  startDate: string;
  endDate: string;
}

/**
 * The two semesters of a new academic year, split at the start of February (the usual Tekup calendar).
 * Returns null when the dates do not cross a 1st of February.
 */
export function defaultSemesters(start: string, end: string): NewPeriod[] | null {
  if (!start || !end || end <= start) {
    return null;
  }
  const firstYear = Number(start.substring(0, 4));
  const split = `${firstYear + 1}-02-01`;
  if (split <= start || split > end) {
    return null;
  }
  return [
    { code: 'S1', name: 'Semestre 1', startDate: start, endDate: `${firstYear + 1}-01-31` },
    { code: 'S2', name: 'Semestre 2', startDate: split, endDate: end },
  ];
}
