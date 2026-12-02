import { STATEMENT_STATUS, StatementStatus, StatementSummary, minutesText, monthKey } from '@edu/core';

/** The fee columns of the list: teaching, invigilations, PFE students, then the jury seats. */
export type FeeKey = 'teach' | 'surv' | 'stage' | 'jm' | 'jp' | 'jr';

export const FEE_KEYS: FeeKey[] = ['teach', 'surv', 'stage', 'jm', 'jp', 'jr'];

/** What each fee column holds, for the filter "Contient des honoraires de". */
export const FEE_LABEL: Record<FeeKey, string> = {
  teach: 'Enseignement',
  surv: 'Surveillances',
  stage: 'Stages',
  jm: 'Membre de jury',
  jp: 'Président du jury',
  jr: 'Rapporteur',
};

/** A teacher's month in the list: its key ("teacherId|2026-11"), month and amounts by column. */
export interface StatementRow {
  key: string;
  month: string;
  s: StatementSummary;
  amounts: Record<FeeKey, number>;
  /** Whether the month holds work of each kind, paid or included in the salary. */
  has: Record<FeeKey, boolean>;
  ensOk: boolean;
  dirOk: boolean;
  claimed: boolean;
}

export function rowOf(s: StatementSummary): StatementRow {
  const month = monthKey(s.year, s.month);
  return {
    key: `${s.teacherId}|${month}`,
    month,
    s,
    amounts: {
      teach: s.teachingAmount,
      surv: s.invigilationAmount,
      stage: s.supervisionAmount,
      jm: s.memberAmount,
      jp: s.presidentAmount,
      jr: s.reporterAmount,
    },
    has: {
      teach: s.plannedSessions > 0 || s.countedHours > 0 || s.teachingAmount > 0,
      surv: s.invigilations > 0 || s.invigilationAmount > 0,
      stage: s.pfeStudents > 0 || s.supervisionAmount > 0,
      jm: s.members > 0 || s.memberAmount > 0,
      jp: s.presidents > 0 || s.presidentAmount > 0,
      jr: s.reporters > 0 || s.reporterAmount > 0,
    },
    ensOk: s.status === 'TEACHER_APPROVED' || s.status === 'APPROVED',
    dirOk: s.status === 'APPROVED',
    claimed: s.status === 'CLAIMED',
  };
}

/** A month the teacher did nothing in, and nobody acted on: not an état to check. */
export function isIdle(s: StatementSummary): boolean {
  return (
    s.status === 'OPEN' &&
    s.totalAmount === 0 &&
    s.plannedSessions === 0 &&
    s.invigilations === 0 &&
    s.pfeStudents === 0 &&
    s.juries === 0 &&
    s.claims === 0
  );
}

/** "1 215,000": three decimals, a space between thousands, a decimal comma. */
export function amountText(n: number): string {
  const [whole, decimals] = Math.abs(n).toFixed(3).split('.');
  return `${n < 0 ? '-' : ''}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${decimals}`;
}

/** "28 h 15" from hours. */
export function hoursLabel(hours: number): string {
  return minutesText(Math.round(hours * 60));
}

/** "28 nov." from an instant. */
export function shortDay(at: string | null): string {
  return at ? new Date(at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '';
}

/** "2 soutenances", "1 étudiant". */
export function plural(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}

/** The value a column sorts by. */
export function sortValue(r: StatementRow, key: string): number | string {
  switch (key) {
    case 'num':
      return r.s.employeeNumber ?? '';
    case 'name':
      return r.s.teacherName;
    case 'month':
      return r.month;
    case 'total':
      return r.s.totalAmount;
    case 'ens':
      return r.ensOk ? 1 : 0;
    case 'dir':
      return r.dirOk ? 1 : 0;
    default:
      return r.amounts[key as FeeKey] ?? 0;
  }
}

/** The états as a spreadsheet (semicolons, decimal commas), for Excel. */
export function csvOf(rows: StatementRow[]): string {
  const cell = (v: string | number | null) => {
    const text = typeof v === 'number' ? v.toFixed(3).replace('.', ',') : (v ?? '');
    return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const head = [
    'Matricule',
    'Enseignant',
    'Grade',
    'Statut',
    'Mois',
    ...FEE_KEYS.map((k) => FEE_LABEL[k]),
    'Total',
    'Validé par l’enseignant',
    'Approuvé par la direction',
    'État',
  ];
  const lines = rows.map((r) =>
    [
      r.s.employeeNumber,
      r.s.teacherName,
      r.s.gradeLabel,
      r.s.permanent ? 'Permanent' : 'Vacataire',
      r.month,
      ...FEE_KEYS.map((k) => r.amounts[k]),
      r.s.totalAmount,
      r.s.teacherApprovedAt ? r.s.teacherApprovedAt.slice(0, 10) : '',
      r.s.directionApprovedAt ? r.s.directionApprovedAt.slice(0, 10) : '',
      STATEMENT_STATUS[r.s.status as StatementStatus].label,
    ]
      .map(cell)
      .join(';'),
  );
  return [head.map(cell).join(';'), ...lines].join('\r\n');
}
