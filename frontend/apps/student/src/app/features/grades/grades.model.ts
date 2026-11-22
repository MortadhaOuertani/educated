export interface Exam {
  id: string;
  subjectName: string;
  assessmentType: string;
  examDate: string;
  startTime: string;
  endTime: string;
  roomCodes: string[];
}

export interface Grade {
  subjectCode: string;
  subjectName: string;
  assessmentType: string;
  score: number | null;
  maxScore: number;
  reason: string | null;
}

export interface ReportCard {
  id: string;
  average: number | null;
  rankInClass: number | null;
  creditsEarned: number;
  appreciation: string | null;
  subjects: {
    subjectCode: string;
    subjectName: string;
    coefficient: number;
    average: number;
    validated: boolean;
  }[];
}

/** Why there is no score, as shown to the student. */
export const GRADE_REASON: Record<string, string> = {
  JUSTIFIED_ABSENCE: 'Absence justifiée',
  UNJUSTIFIED_ABSENCE: 'Absence non justifiée',
  EXEMPTED: 'Dispensé(e)',
  FRAUD: 'Fraude',
};
