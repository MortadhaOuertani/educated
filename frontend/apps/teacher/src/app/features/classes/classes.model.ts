export interface Material {
  id: string;
  title: string;
  materialType: string;
  visibleToStudents: boolean;
  createdAt: string;
}

export interface JournalEntry {
  id: string;
  sessionOccurrenceId: string;
  content: string;
  confirmedAt: string;
}

export interface Homework {
  id: string;
  title: string;
  assignedDate: string;
  dueDate: string | null;
}

export interface Session {
  id: string;
  date: string;
  teachingAssignmentId: string;
}

export const MATERIAL_TYPES = ['COURSE', 'TUTORIAL', 'LAB', 'PROJECT', 'QUIZ', 'SUPERVISED_TEST', 'EXAM'];
