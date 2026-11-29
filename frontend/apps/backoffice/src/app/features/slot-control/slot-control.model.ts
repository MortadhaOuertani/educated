/** A session as the slot control sends it (same shape as GET /api/emploidutemps/sessions). */
export interface ControlSession {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  subjectName: string | null;
  teacherName: string | null;
  classCode: string | null;
  roomCode: string | null;
}

export type ConflictKind = 'ROOM' | 'TEACHER' | 'CLASS';

export interface Conflict {
  kind: ConflictKind;
  resourceId: string;
  resourceLabel: string | null;
  date: string;
  overlapMinutes: number;
  first: ControlSession;
  second: ControlSession;
}

/** GET /api/emploidutemps/slot-control */
export interface SlotControl {
  from: string;
  to: string;
  scheduled: number;
  conflicts: Conflict[];
  withoutTeacher: ControlSession[];
  withoutRoom: ControlSession[];
}

export const KIND_LABEL: Record<ConflictKind, { title: string; resource: string }> = {
  ROOM: { title: 'Conflits de salle', resource: 'Salle' },
  TEACHER: { title: "Conflits d'enseignant", resource: 'Enseignant' },
  CLASS: { title: 'Conflits de classe', resource: 'Classe' },
};

/** The conflicts of one room, teacher or class, the most loaded first. */
export interface ConflictGroup {
  label: string;
  conflicts: Conflict[];
}

export function groupConflicts(conflicts: Conflict[]): ConflictGroup[] {
  const groups = new Map<string, ConflictGroup>();
  for (const c of conflicts) {
    const key = c.resourceId;
    const group = groups.get(key) ?? { label: c.resourceLabel ?? '—', conflicts: [] };
    group.conflicts.push(c);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.conflicts.length - a.conflicts.length);
}

/** "2 séances en même temps" when they start and end together, otherwise "se chevauchent 45 min". */
export function overlapText(c: Conflict): string {
  const same = c.first.startTime === c.second.startTime && c.first.endTime === c.second.endTime;
  return same ? '2 séances en même temps' : `se chevauchent ${c.overlapMinutes} min`;
}

/** Conflicts per weekday, Monday first (Lun … Sam). */
export function perWeekday(conflicts: Conflict[]): { day: string; count: number }[] {
  const days = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
  const counts = new Array(6).fill(0);
  for (const c of conflicts) {
    const index = (new Date(c.date + 'T12:00:00').getDay() + 6) % 7;
    if (index < 6) {
      counts[index]++;
    }
  }
  return days.map((day, i) => ({ day, count: counts[i] }));
}
