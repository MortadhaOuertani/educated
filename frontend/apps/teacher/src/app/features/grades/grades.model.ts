export interface Period {
  id: string;
  code: string;
  name: string;
}

export interface Row {
  studentId: string;
  matricule: string | null;
  fullName: string | null;
  score: number | null;
  reason: string | null;
}

export interface Grid {
  id: string;
  subjectName: string;
  classCode: string;
  assessmentType: string;
  maxScore: number;
  status: 'OPEN' | 'IN_PROGRESS' | 'CONFIRMED' | 'PUBLISHED';
  rows: Row[];
}

export interface Invigilation {
  examId: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  roomCode: string | null;
  role: string;
}

/** Returns why a grade line is wrong, or null (same rules as the backend). */
export function gradeProblem(score: number | null, reason: string | null, maxScore: number): string | null {
  if (score !== null && reason) {
    return 'Donnez une note ou un motif, pas les deux.';
  }
  if (score !== null && (score < 0 || score > maxScore)) {
    return `La note doit être entre 0 et ${maxScore}.`;
  }
  return null;
}

export const ASSESSMENT_TYPES = ['EXAM', 'TEST', 'SUPERVISED_TEST', 'PRACTICAL', 'PROJECT', 'ORAL'];
