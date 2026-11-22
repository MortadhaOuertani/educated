import { LocalizedText } from '@edu/core';

/** A subject the teacher teaches to one class. */
export interface Assignment {
  id: string;
  subjectCode: string;
  subjectName: LocalizedText;
  sessionType: string;
  plannedHours: number | null;
  schoolClassId: string;
  classCode: string | null;
}
