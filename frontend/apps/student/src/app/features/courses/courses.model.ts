import { LocalizedText } from '@edu/core';

export interface Subject {
  id: string;
  subjectCode: string;
  subjectName: LocalizedText;
  sessionType: string;
  plannedHours: number | null;
  teacherName: string | null;
}

export interface Material {
  id: string;
  subjectName: LocalizedText;
  title: string;
  materialType: string;
  description: string | null;
  publishedAt: string | null;
}

export interface Homework {
  id: string;
  subjectName: LocalizedText;
  title: string;
  description: string | null;
  dueDate: string | null;
}
