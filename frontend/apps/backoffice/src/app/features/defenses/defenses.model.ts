export interface DefenseSession {
  id: string;
  academicYearId: string;
  name: string;
  startDate: string;
  endDate: string;
  requestsOpenFrom: string | null;
  requestsOpenTo: string | null;
}

export interface Defense {
  id: string;
  internshipId: string;
  juryId: string;
  internshipTitle: string;
  studentName: string | null;
  date: string | null;
  startTime: string;
  endTime: string;
  status: string;
  grade: number | null;
  mention: string | null;
  published: boolean;
}

export interface Jury {
  id: string;
  code: string;
  juryDate: string;
  roomId: string | null;
  members: { teacherId: string | null; name: string | null; role: string }[];
  defenses: Defense[];
}

export interface Company {
  id: string;
  name: string;
  sector: string | null;
  email: string | null;
  partner: boolean;
  phone: string | null;
  address: unknown;
  active: boolean;
}

/** An internship ready for a defense (GET /api/stages/internships?status=AUTHORIZED_TO_DEFEND). */
export interface ReadyInternship {
  id: string;
  title: string;
  studentName: string | null;
  requestedSessionId: string | null;
}

export interface TeacherOption {
  id: string;
  person: { firstName: string | null; lastName: string | null };
}

export interface RoomOption {
  id: string;
  code: string;
}

export const DEFENSE_STATUS: Record<string, string> = {
  PLANNED: 'Prévue',
  HELD: 'Soutenue',
  CANCELLED: 'Annulée',
};

/** A grade between 0 and 20 (the backend refuses anything else). */
export function gradeIsValid(grade: number | null): boolean {
  return grade !== null && grade >= 0 && grade <= 20;
}
