import { LocalizedText } from '@edu/core';

/** The teacher's own record (GET /api/teacher/profile). */
export interface TeacherProfile {
  id: string;
  employeeNumber: string;
  person: { firstName: string | null; lastName: string | null; email: string | null; mobile: string | null };
  grade: LocalizedText | null;
  employmentType: string;
  hireDate: string | null;
  statutoryHours: number | null;
  maxWeeklyHours: number | null;
}

export const EMPLOYMENT_TYPE: Record<string, string> = {
  PERMANENT: 'Permanent',
  CONTRACT: 'Contractuel',
  VISITING: 'Vacataire',
};
