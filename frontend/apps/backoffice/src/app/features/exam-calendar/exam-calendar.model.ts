export interface ExamSession {
  id: string;
  name: string;
  sessionType: string;
  academicPeriodId: string;
  startDate: string;
  endDate: string;
  published: boolean;
}

export interface Exam {
  id: string;
  subjectName: string;
  assessmentType: string;
  examDate: string;
  startTime: string;
  endTime: string;
  classCodes: string[];
  roomCodes: string[];
  invigilators: string[];
  studyPlanSubjectId: string;
  classIds: string[];
  roomIds: string[];
  invigilatorIds: string[];
}

export interface SubjectOption {
  studyPlanSubjectId: string;
  subjectName: { fr: string | null };
}

export interface TeacherOption {
  id: string;
  person: { firstName: string | null; lastName: string | null };
}

export interface RoomOption {
  id: string;
  code: string;
  capacity: number | null;
}

export const EXAM_SESSION_TYPE: Record<string, string> = {
  MAIN: 'Session principale',
  RESIT: 'Session de rattrapage',
  CONTINUOUS: 'Contrôle continu',
};

/** One entry per subject (a subject can be taught as a lecture and a lab in the same class). */
export function uniqueSubjects(options: SubjectOption[]): SubjectOption[] {
  const seen = new Set<string>();
  return options.filter((o) => {
    if (seen.has(o.studyPlanSubjectId)) {
      return false;
    }
    seen.add(o.studyPlanSubjectId);
    return true;
  });
}

/** Exams sorted by day and time. */
export function sortExams(exams: Exam[]): Exam[] {
  return [...exams].sort((a, b) => (a.examDate + a.startTime).localeCompare(b.examDate + b.startTime));
}
