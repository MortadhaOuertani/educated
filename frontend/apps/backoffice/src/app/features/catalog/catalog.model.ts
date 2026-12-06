import { LocalizedText } from '@edu/core';

export interface Subject {
  id: string;
  code: string;
  name: LocalizedText;
  defaultCoefficient: number | null;
  defaultCredits: number | null;
  active: boolean;
  description?: string | null;
  /** Its label on report cards (empty = its name). */
  reportLabel?: string | null;
  nature?: string | null;
  defaultHours?: number | null;
}

/** The natures a subject can have. */
export const SUBJECT_NATURE: Record<string, string> = {
  Fondamentale: 'Fondamentale',
  Transversale: 'Transversale',
  Optionnelle: 'Optionnelle',
  Pratique: 'Pratique',
};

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
  projectHours?: number | null;
  assessments: Assessment[];
  /** Rules of the subject in its unit (absent in older answers). */
  eliminatoryMark?: number | null;
  deferred?: boolean;
  deferredSemester?: number | null;
  optional?: boolean;
  reportOrder?: number | null;
  reportLabel?: string | null;
  optionalGroup?: string | null;
  noGrade?: boolean;
  internship?: boolean;
  maxStudents?: number | null;
  excludedBeforeInternship?: boolean;
  ignoreIfNoGrade?: boolean;
  hiddenInReport?: boolean;
  /** WEEKLY, FORTNIGHTLY or WEEKLY_THEN_FORTNIGHTLY; empty = worked out from its hours. */
  rhythm?: string | null;
}

/** How often a subject is taught over the semester. */
export const SUBJECT_RHYTHM: Record<string, string> = {
  WEEKLY: 'Hebdomadaire',
  FORTNIGHTLY: 'Par quinzaine',
  WEEKLY_THEN_FORTNIGHTLY: 'Hebdomadaire en P1, par quinzaine en P2',
};

/** Hour volume of a subject taught to a class (GET /api/emploidutemps/hour-volumes). */
export interface HourVolume {
  teachingAssignmentId: string;
  plannedHours: number | null;
  scheduledHours: number;
  doneHours: number;
  cancelledHours: number;
  remainingHours: number | null;
  donePercent: number | null;
}

/** Total hour volume of a subject in a plan: cours + TD + TP + projet. */
export function totalHours(
  s: Pick<PlanSubject, 'lectureHours' | 'tutorialHours' | 'labHours' | 'projectHours'>,
): number {
  return (s.lectureHours ?? 0) + (s.tutorialHours ?? 0) + (s.labHours ?? 0) + (s.projectHours ?? 0);
}

/** The planned hours of an assignment from its plan subject: cours for a lecture, TD for a tutorial, TP for a lab. */
export function hoursFor(subject: PlanSubject, sessionType: string): number | null {
  switch (sessionType) {
    case 'LECTURE':
      return subject.lectureHours;
    case 'TUTORIAL':
      return subject.tutorialHours;
    case 'LAB':
      return subject.labHours;
    default:
      return subject.projectHours ?? null;
  }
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
  academicYearId?: string | null;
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

const HOUR_KINDS = ['Cours', 'TD', 'TP', 'Projet'];

/** A subject's hours in the order of HOUR_KINDS. */
export function hourParts(
  s: Pick<PlanSubject, 'lectureHours' | 'tutorialHours' | 'labHours' | 'projectHours'>,
): number[] {
  return [s.lectureHours ?? 0, s.tutorialHours ?? 0, s.labHours ?? 0, s.projectHours ?? 0];
}

/** "63 h : Cours 42, TD 21", with the bar that shows it. */
export function hoursBar(parts: number[]): { parts: number[]; total: number; text: string } {
  const total = parts.reduce((sum, p) => sum + p, 0);
  const kinds = parts.map((p, i) => (p > 0 ? `${HOUR_KINDS[i]} ${p}` : '')).filter(Boolean);
  return { parts, total: total || 1, text: total > 0 ? `${total} h : ${kinds.join(', ')}` : 'Aucune heure' };
}
