/** A published grade of the student (GET /api/student/grades), shown on Notes and on the home page. */
export interface Grade {
  subjectCode: string;
  subjectName: string;
  assessmentType: string;
  score: number | null;
  maxScore: number;
  reason: string | null;
}

/** Why there is no score, as shown to the student. */
export const GRADE_REASON: Record<string, string> = {
  JUSTIFIED_ABSENCE: 'Absence justifiée',
  UNJUSTIFIED_ABSENCE: 'Absence non justifiée',
  EXEMPTED: 'Dispensé(e)',
  FRAUD: 'Fraude',
};
