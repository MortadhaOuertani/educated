import { LocalizedText, PersonInfo } from '@edu/core';

export interface Teacher {
  id: string;
  employeeNumber: string | null;
  person: PersonInfo;
  gradeCode: string;
  grade: LocalizedText;
  employmentType: string;
  statutoryHours: number | null;
  maxWeeklyHours: number | null;
  hireDate: string | null;
  /** The Monday a vacataire's permanent contract started: his work before it is paid as a vacataire's. */
  permanentSince: string | null;
  /** The grade he had as a vacataire: his weeks before the contract are priced at it. */
  visitingGradeCode: string | null;
  visitingGrade: LocalizedText | null;
  hourlyRate: { amount: number | null; currency: string } | null;
  eveningHourlyRate: number | null;
  supervisionRate: number | null;
  studentsToSupervise: number | null;
  semesterHours: number | null;
  active: boolean;
  /** The département he belongs to (meetings invite « les enseignants du département »). */
  departmentId: string | null;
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
  /** Day hourly rate in TND; it and the values below fill the form of a new teacher with this grade. */
  hourlyRate: number | null;
  eveningHourlyRate: number | null;
  /** Pay for supervising one student (encadrement), TND. */
  supervisionRate: number | null;
  studentsToSupervise: number | null;
  /** Teaching hours due per semester. */
  semesterHours: number | null;
  /** Pay for one hour of exam invigilation, by day and in the evening, TND. */
  invigilationRate: number | null;
  eveningInvigilationRate: number | null;
  /** Pay for a PFE jury seat (president or member), and for the rapporteur, per defense, TND. */
  juryRate: number | null;
  reporterRate: number | null;
  active: boolean;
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
