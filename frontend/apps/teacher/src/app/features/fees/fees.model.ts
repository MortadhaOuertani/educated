import { FeeLine, FeeSheet } from '@edu/core';

/** A semester of the current year (GET /teacher/periods). */
export interface TeacherPeriod {
  id: string;
  code: string;
  name: string;
  orderIndex: number;
  startDate: string;
  endDate: string;
}

/** GET /teacher/fees: the semester's paid work so far, and all the teacher's sheets (newest first). */
export interface MyFees {
  work: FeeLine[];
  sheets: FeeSheet[];
}

/** The sheet of this semester waiting for the teacher's answer, if any. */
export function sheetToCheck(sheets: FeeSheet[], periodId: string): FeeSheet | null {
  return sheets.find((s) => s.academicPeriodId === periodId && s.status === 'PENDING') ?? null;
}

/** What the teacher is paid for, in one sentence, from his status. */
export function payRule(permanent: boolean): string {
  return permanent
    ? 'Permanent : vos heures de jour sont comprises dans votre salaire jusqu’à la charge de votre grade par semestre. Vous êtes payé pour les heures de jour au-delà (heures supplémentaires), les heures du soir, les surveillances et jurys du soir, et chaque étudiant PFE au-delà du nombre de votre grade.'
    : 'Vacataire : vous êtes payé pour chaque heure enseignée (jour ou soir), chaque surveillance, chaque étudiant PFE encadré et chaque jury.';
}
