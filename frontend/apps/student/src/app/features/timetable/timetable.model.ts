import { CalendarEvent, CalendarTone } from '@edu/ui';

export interface Session {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  sessionType: string;
  status: string;
  makeUp: boolean;
  cancellationReason: string | null;
  subjectName: string | null;
  teacherName: string | null;
  roomCode: string | null;
}

export const SESSION_TYPE: Record<string, string> = {
  LECTURE: 'Cours',
  TUTORIAL: 'TD',
  LAB: 'TP',
  PROJECT: 'Projet',
};

/** The colour of each kind of session (the legend of the page says the same). */
const TYPE_TONE: Record<string, CalendarTone> = {
  LECTURE: 'blue',
  TUTORIAL: 'green',
  LAB: 'cyan',
  PROJECT: 'amber',
};

/** The class sessions as calendar events: cancelled ones struck through, make-ups in violet, the rest by kind. */
export function toCalendarEvents(sessions: Session[]): CalendarEvent[] {
  return sessions.map((s) => ({
    id: s.id,
    title: [s.subjectName ?? 'Séance', SESSION_TYPE[s.sessionType] ?? s.sessionType, s.roomCode]
      .filter(Boolean)
      .join(' · '),
    date: s.date,
    startTime: s.startTime,
    endTime: s.endTime,
    tone: s.status === 'CANCELLED' ? 'cancelled' : s.makeUp ? 'violet' : (TYPE_TONE[s.sessionType] ?? 'blue'),
  }));
}
