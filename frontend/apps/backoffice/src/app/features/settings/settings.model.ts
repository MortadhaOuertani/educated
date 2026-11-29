import { LocalizedText } from '@edu/core';

export interface Cycle {
  id: string;
  code: string;
  name: LocalizedText;
  durationYears: number | null;
  active: boolean;
}

export interface Program {
  id: string;
  code: string;
  name: LocalizedText;
  diplomaTitle: string | null;
  diplomaId: string | null;
  active: boolean;
}

export interface Diploma {
  id: string;
  code: string;
  name: string;
  active: boolean;
}

export interface Specialization {
  id: string;
  code: string;
  name: LocalizedText;
  programId: string;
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
  specializationId: string | null;
  active: boolean;
}

export interface Room {
  id: string;
  code: string;
  name: string | null;
  capacity: number | null;
  roomType: string;
  floor: number | null;
  equipment: string | null;
  active: boolean;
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
  /** Set for a semester the year already has (its code cannot change). */
  id?: string;
  code: string;
  name: string;
  startDate: string;
  endDate: string;
}

/** The same day one year later: "2026-09-01" → "2027-09-01" (29 February → 28). */
export function nextYear(iso: string): string {
  return iso ? `${Number(iso.slice(0, 4)) + 1}${iso.slice(4).replace('-02-29', '-02-28')}` : '';
}

/** "2026-2027" → "2027-2028"; another code gets « (copie) ». */
export function nextYearCode(code: string): string {
  const m = /^(\d{4})-(\d{4})$/.exec(code);
  return m ? `${Number(m[1]) + 1}-${Number(m[2]) + 1}` : `${code} (copie)`;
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
