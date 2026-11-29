export interface Visit {
  id: string;
  studentId: string;
  visitedAt: string;
  reason: string;
  careGiven: string | null;
  guardiansNotified: boolean;
  followUp: string | null;
}

export interface Ticket {
  id: string;
  studentId: string;
  reason: string;
  validForDate: string;
  note: string | null;
}

export interface AccessPoint {
  id: string;
  code: string;
  name: string;
  siteId?: string | null;
  active: boolean;
}

export interface AccessEvent {
  id: string;
  accessPointCode: string;
  personType: string;
  personId: string;
  occurredAt: string;
  direction: 'IN' | 'OUT';
  method: string;
  granted: boolean;
}

export interface StudentOption {
  id: string;
  matricule: string;
  person: { firstName: string | null; lastName: string | null };
}

export const TICKET_REASON: Record<string, string> = {
  LATE_ARRIVAL: 'Retard',
  AFTER_ABSENCE: 'Retour après absence',
  OTHER: 'Autre',
};

export const ACCESS_METHOD: Record<string, string> = {
  CARD: 'Carte',
  QR_CODE: 'QR code',
  MANUAL: 'Manuel',
};

/** "NOM Prénom (matricule)" by student id, for the lists that only carry the id. */
export function studentNames(students: StudentOption[]): Record<string, string> {
  const names: Record<string, string> = {};
  for (const s of students) {
    names[s.id] = `${(s.person.lastName ?? '').toUpperCase()} ${s.person.firstName ?? ''} (${s.matricule})`.trim();
  }
  return names;
}
