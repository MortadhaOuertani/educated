export { GRADE_REASON } from '../../shared/grades';
export type { Grade } from '../../shared/grades';

export interface Exam {
  id: string;
  subjectName: string;
  assessmentType: string;
  examDate: string;
  startTime: string;
  endTime: string;
  roomCodes: string[];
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
