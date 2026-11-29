import { LocalizedText } from '@edu/core';
import { PlanSubject, StudyPlan, totalHours, weightsText } from './catalog.model';

/** What this page reads of the Paramétrage lists (GET /api/parametrage/...). */
export interface PathLevel {
  id: string;
  code: string;
  name: LocalizedText;
  programId: string;
  specializationId: string | null;
}

export interface PathOption {
  id: string;
  code: string;
  name: LocalizedText | string;
  diplomaId?: string | null;
}

/** A teaching unit (panier de matières) with where it sits: its plan's level and semester, and the level's path. */
export interface UnitRow {
  id: string;
  code: string;
  name: string;
  planId: string;
  levelId: string;
  level: string;
  semester: string;
  coefficient: number | null;
  credits: number | null;
  subjectCount: number;
  subjects: PlanSubject[];
  programId: string;
  specializationId: string;
  diplomaId: string;
}

/** A subject of a unit, flattened with its unit, for the "Matières des unités" list. */
export interface UnitSubjectRow {
  id: string;
  unitId: string;
  unit: string;
  levelId: string;
  level: string;
  semester: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  coefficient: number | null;
  credits: number | null;
  hours: number;
  regime: string;
  eliminatoryMark: number | null;
  deferred: boolean;
  /** The semester the subject is taught in (période report), its unit's when not set. */
  deferredSemester: string;
  optional: boolean;
  programId: string;
  specializationId: string;
  diplomaId: string;
  planSubject: PlanSubject;
}

export const semesterLabel = (n: number | null | undefined): string => (n ? `Semestre ${n}` : '');

/** Every unit of every plan, with its level, semester and the level's filière, spécialité and diplôme. */
export function unitRows(plans: StudyPlan[], levels: PathLevel[], programs: PathOption[]): UnitRow[] {
  const levelById = new Map(levels.map((l) => [l.id, l]));
  const programById = new Map(programs.map((p) => [p.id, p]));
  return plans.flatMap((plan) => {
    const level = levelById.get(plan.studyLevelId);
    const program = level ? programById.get(level.programId) : undefined;
    return plan.units.map((u) => ({
      id: u.id,
      code: u.code,
      name: u.name.fr ?? u.code,
      planId: plan.id,
      levelId: plan.studyLevelId,
      level: level?.name.fr ?? level?.code ?? '—',
      semester: semesterLabel(plan.semesterNumber),
      coefficient: u.coefficient,
      credits: u.credits,
      subjectCount: u.subjects.length,
      subjects: u.subjects,
      programId: level?.programId ?? '',
      specializationId: level?.specializationId ?? '',
      diplomaId: program?.diplomaId ?? '',
    }));
  });
}

/** The subjects of the units, one row each. */
export function unitSubjectRows(units: UnitRow[], assessmentLabels: Record<string, string>): UnitSubjectRow[] {
  return units.flatMap((u) =>
    u.subjects.map((s) => ({
      id: s.id,
      unitId: u.id,
      unit: u.name,
      levelId: u.levelId,
      level: u.level,
      semester: u.semester,
      subjectId: s.subjectId,
      subjectCode: s.subjectCode,
      subjectName: s.subjectName.fr ?? s.subjectCode,
      coefficient: s.coefficient,
      credits: s.credits,
      hours: totalHours(s),
      regime: weightsText(s.assessments, assessmentLabels),
      eliminatoryMark: s.eliminatoryMark ?? null,
      deferred: s.deferred ?? false,
      deferredSemester: semesterLabel(s.deferredSemester) || u.semester,
      optional: s.optional ?? false,
      programId: u.programId,
      specializationId: u.specializationId,
      diplomaId: u.diplomaId,
      planSubject: s,
    })),
  );
}
