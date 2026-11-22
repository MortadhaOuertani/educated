import { LocalizedText } from '@edu/core';

export interface Subject {
  id: string;
  code: string;
  name: LocalizedText;
  defaultCoefficient: number | null;
  defaultCredits: number | null;
  active: boolean;
}

export interface Assessment {
  assessmentType: string;
  weightPercent: number;
}

export interface PlanSubject {
  id: string;
  subjectId: string;
  subjectCode: string;
  subjectName: LocalizedText;
  coefficient: number | null;
  credits: number | null;
  lectureHours: number | null;
  tutorialHours: number | null;
  labHours: number | null;
  assessments: Assessment[];
}

export interface Unit {
  id: string;
  code: string;
  name: LocalizedText;
  coefficient: number | null;
  credits: number | null;
  subjects: PlanSubject[];
}

export interface StudyPlan {
  id: string;
  code: string;
  studyLevelId: string;
  semesterNumber: number;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  units: Unit[];
}

export interface LevelOption {
  id: string;
  code: string;
}

export interface TeacherOption {
  id: string;
  employeeNumber: string;
  person: { firstName: string | null; lastName: string | null };
}

export interface Assignment {
  id: string;
  studyPlanSubjectId: string;
  subjectCode: string;
  subjectName: LocalizedText;
  sessionType: string;
  plannedHours: number | null;
  teacherId: string | null;
  teacherName: string | null;
}

export const PLAN_STATUS: Record<string, { label: string; badge: string }> = {
  DRAFT: { label: 'Brouillon', badge: 'badge-info' },
  ACTIVE: { label: 'Actif', badge: 'badge-success' },
  ARCHIVED: { label: 'Archivé', badge: 'badge-warning' },
};

/** "Examen 60 %, Contrôle continu 40 %" from the weights of a subject. */
export function weightsText(assessments: Assessment[], labels: Record<string, string>): string {
  return assessments.map((a) => `${labels[a.assessmentType] ?? a.assessmentType} ${a.weightPercent} %`).join(', ');
}

/** The weights of a subject must add up to 100 %. Returns the problem, or null. */
export function weightsProblem(examWeight: number, testWeight: number): string | null {
  if (examWeight < 0 || testWeight < 0) {
    return 'Les poids ne peuvent pas être négatifs.';
  }
  return examWeight + testWeight === 100 ? null : 'Les poids doivent faire 100 % au total.';
}

/** Every subject of a plan, with its unit, for the assignment form. */
export function planSubjectsOf(plans: StudyPlan[]): { plan: StudyPlan; subject: PlanSubject }[] {
  const result: { plan: StudyPlan; subject: PlanSubject }[] = [];
  for (const plan of plans) {
    for (const unit of plan.units) {
      for (const subject of unit.subjects) {
        result.push({ plan, subject });
      }
    }
  }
  return result;
}
