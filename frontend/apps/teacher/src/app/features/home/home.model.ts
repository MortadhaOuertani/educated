/** A session of the teacher, as returned by GET /api/teacher/sessions. */
export interface HomeSession {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  subjectName: string | null;
  classCode: string | null;
  roomCode: string | null;
}

/** An exam the teacher watches (GET /api/teacher/invigilations). */
export interface Invigilation {
  examId: string;
  subjectName: string | null;
  examDate: string;
  startTime: string;
  endTime: string;
  roomCode: string | null;
  role: string;
}

/** The fields of a supervised internship the home page needs (GET /api/teacher/internships). */
export interface SupervisedInternship {
  id: string;
  studentName: string | null;
  title: string;
  status: string;
}

export const INVIGILATION_ROLE: Record<string, string> = {
  HEAD_INVIGILATOR: 'Responsable de salle',
  INVIGILATOR: 'Surveillant',
};

/** Sessions of the given day that are not cancelled, in time order. */
export function sessionsOn(sessions: HomeSession[], day: string): HomeSession[] {
  return sessions
    .filter((s) => s.date === day && s.status !== 'CANCELLED')
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/** Invigilations from today on, soonest first, at most `limit`. */
export function upcomingInvigilations(items: Invigilation[], today: string, limit: number): Invigilation[] {
  return items
    .filter((i) => i.examDate >= today)
    .sort((a, b) => (a.examDate + a.startTime).localeCompare(b.examDate + b.startTime))
    .slice(0, limit);
}

/** The next sessions after today (not cancelled), soonest first, at most `limit`. */
export function sessionsAfter(sessions: HomeSession[], day: string, limit: number): HomeSession[] {
  return sessions
    .filter((s) => s.date > day && s.status !== 'CANCELLED')
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))
    .slice(0, limit);
}
