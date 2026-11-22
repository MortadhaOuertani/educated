import { LocalizedText, PersonInfo } from '@edu/core';

export interface Teacher {
  id: string;
  employeeNumber: string | null;
  person: PersonInfo;
  grade: LocalizedText;
  employmentType: string;
  statutoryHours: number | null;
  active: boolean;
}

export interface MakeUpRequest {
  id: string;
  subjectName: LocalizedText;
  teacherName: string | null;
  requestedDate: string;
  startTime: string;
  endTime: string;
  reason: string | null;
  status: string;
}

export interface TeacherGrade {
  id: string;
  code: string;
  label: LocalizedText;
}

/** Hours assigned to a teacher in the year, compared to the statutory hours. */
export interface Workload {
  teacherId: string;
  statutoryHours: number | null;
  assignedHours: number;
  overloaded: boolean;
}

/** "120 h sur 192 h" or "120 h" when there are no statutory hours. */
export function workloadText(workload: Workload): string {
  return workload.statutoryHours
    ? `${workload.assignedHours} h sur ${workload.statutoryHours} h`
    : `${workload.assignedHours} h`;
}
