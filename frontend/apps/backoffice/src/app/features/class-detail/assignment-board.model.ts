import { AcademicPeriod, LocalizedText } from '@edu/core';

/** A subject of a study plan, as GET /api/pedagogie/study-plans gives it. */
export interface PlanSubject {
  id: string;
  subjectCode: string;
  subjectName: LocalizedText;
  lectureHours: number | null;
  tutorialHours: number | null;
  labHours: number | null;
  projectHours?: number | null;
  deferredSemester?: number | null;
}

export interface Plan {
  studyLevelId: string;
  semesterNumber: number;
  units: { subjects: PlanSubject[] }[];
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
  semesterNumber: number | null;
  teacherFrom?: string | null;
  teacherTo?: string | null;
  groupCode?: string | null;
}

/** One card of the board: a subject of the level for one kind of session, and its assignment if any. */
export interface BoardCard {
  key: string;
  planSubjectId: string;
  subject: string;
  subjectCode: string;
  sessionType: string;
  semester: number;
  /** Taught in another semester than its plan's (période de report). */
  deferred: boolean;
  hours: number;
  perWeek: number;
  assignment: Assignment | null;
}

const HOURS: Record<string, (s: PlanSubject) => number | null | undefined> = {
  LECTURE: (s) => s.lectureHours,
  TUTORIAL: (s) => s.tutorialHours,
  LAB: (s) => s.labHours,
  PROJECT: (s) => s.projectHours,
};

/** The teaching weeks of a semester (its parts, P1 + P2), 14 when unknown. */
export function weeksIn(period: AcademicPeriod | undefined): number {
  const weeks = (period?.parts ?? []).reduce((sum, p) => sum + p.lastWeek - p.firstWeek + 1, 0);
  return weeks || 14;
}

/**
 * The cards of a level: each subject of its plans once per kind of session it has hours for (or is assigned to),
 * a lecture when it has none.
 */
export function boardCards(
  plans: Plan[],
  levelId: string,
  assignments: Assignment[],
  periods: AcademicPeriod[],
): BoardCard[] {
  return plans
    .filter((p) => p.studyLevelId === levelId)
    .flatMap((plan) =>
      plan.units.flatMap((unit) =>
        unit.subjects.flatMap((s) => {
          const mine = assignments.filter((a) => a.studyPlanSubjectId === s.id);
          const types = new Set([
            ...Object.keys(HOURS).filter((t) => (HOURS[t](s) ?? 0) > 0),
            ...mine.map((a) => a.sessionType),
          ]);
          if (types.size === 0) {
            types.add('LECTURE');
          }
          const semester = s.deferredSemester ?? plan.semesterNumber;
          return [...types].map((type) => {
            const assignment = mine.find((a) => a.sessionType === type) ?? null;
            const hours = assignment?.plannedHours ?? HOURS[type](s) ?? 0;
            return {
              key: `${s.id}:${type}`,
              planSubjectId: s.id,
              subject: s.subjectName.fr ?? s.subjectCode,
              subjectCode: s.subjectCode,
              sessionType: type,
              semester,
              deferred: s.deferredSemester != null && s.deferredSemester !== plan.semesterNumber,
              hours,
              perWeek: Math.round((hours / weeksIn(periods[semester - 1])) * 10) / 10,
              assignment,
            };
          });
        }),
      ),
    )
    .sort((a, b) => a.subject.localeCompare(b.subject) || a.sessionType.localeCompare(b.sessionType));
}

/** A teacher's planned hours per week in a semester, from the year's assignments. */
export function weeklyLoad(assignments: Assignment[], teacherId: string, semester: number, weeks: number): number {
  const hours = assignments
    .filter((a) => a.teacherId === teacherId && a.semesterNumber === semester)
    .reduce((sum, a) => sum + (a.plannedHours ?? 0), 0);
  return Math.round((hours / weeks) * 10) / 10;
}
