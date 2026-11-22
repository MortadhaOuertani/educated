import { CalendarEvent, CalendarTone } from '@edu/ui';

export interface TeacherSession {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  makeUp: boolean;
  teachingAssignmentId: string;
  subjectName: string | null;
  classCode: string | null;
  roomCode: string | null;
}

export interface MakeUpRequest {
  id: string;
  subjectName: { fr: string };
  requestedDate: string;
  startTime: string;
  endTime: string;
  status: string;
}

export const MAKE_UP_STATUS: Record<string, string> = {
  REQUESTED: 'Demandée',
  CONFIRMED: 'Confirmée',
  REJECTED: 'Refusée',
  DONE: 'Faite',
};

/** State of a call (GET /api/teacher/call-states). */
export interface CallState {
  sessionId: string;
  state: 'TO_DO' | 'OVERDUE' | 'DONE';
}

export const CALL_STATE: Record<string, { label: string; badge: string }> = {
  TO_DO: { label: 'Appel à faire', badge: 'badge-warning' },
  OVERDUE: { label: 'Délai dépassé : voir la scolarité', badge: 'badge-danger' },
  DONE: { label: 'Appel fait', badge: 'badge-success' },
};

/** Call states by session id. */
export function statesById(states: CallState[]): Record<string, CallState['state']> {
  const byId: Record<string, CallState['state']> = {};
  for (const s of states) {
    byId[s.sessionId] = s.state;
  }
  return byId;
}

/**
 * The sessions as calendar events, coloured by their state: cancelled, make-up (violet), then the call: done (green),
 * deadline passed (red), to do (amber), coming (blue).
 */
export function toCalendarEvents(
  sessions: TeacherSession[],
  states: Record<string, CallState['state']>,
): CalendarEvent[] {
  return sessions.map((s) => ({
    id: s.id,
    title: [s.subjectName ?? 'Séance', s.classCode, s.roomCode].filter(Boolean).join(' · '),
    date: s.date,
    startTime: s.startTime,
    endTime: s.endTime,
    tone: toneOf(s, states[s.id]),
  }));
}

function toneOf(session: TeacherSession, state: CallState['state'] | undefined): CalendarTone {
  if (session.status === 'CANCELLED') {
    return 'cancelled';
  }
  if (session.makeUp) {
    return 'violet';
  }
  if (state === 'DONE') {
    return 'green';
  }
  if (state === 'OVERDUE') {
    return 'red';
  }
  if (state === 'TO_DO') {
    return 'amber';
  }
  return 'blue';
}
