/**
 * Teacher fees (honoraires), shared by the back office and the teacher portal: one sheet per teacher and semester,
 * checked by the teacher before it is paid.
 */

export type FeeKind =
  | 'TEACHING_DAY'
  | 'TEACHING_DAY_EXTRA'
  | 'TEACHING_EVENING'
  | 'INVIGILATION_DAY'
  | 'INVIGILATION_EVENING'
  | 'SUPERVISION'
  | 'JURY'
  | 'REPORTER';

/**
 * PENDING: waiting for the teacher's answer; CONFIRMED: he says it is correct, it can be paid; CLAIMED: he flagged
 * lines, the staff fix them and recalculate; PAID; CANCELLED (its work can be paid again).
 */
export type FeeStatus = 'PENDING' | 'CONFIRMED' | 'CLAIMED' | 'PAID' | 'CANCELLED';

/** One piece of paid work. `id` is null for work not in a sheet yet (the teacher's running total). */
export interface FeeLine {
  id: string | null;
  kind: FeeKind;
  sourceId: string;
  workDate: string;
  /** Hours for teaching and invigilation, 1 for a PFE student or a jury seat. */
  quantity: number;
  rate: number | null;
  amount: number;
  label: string | null;
  /** The teacher's comment when he says the line is wrong. */
  claimComment: string | null;
}

/** A teacher's fee sheet for a semester. */
export interface FeeSheet {
  id: string;
  /** The sheet's number (the « # » column). */
  recordNumber?: number;
  teacherId: string;
  teacherName: string | null;
  gradeLabel: string | null;
  permanent: boolean | null;
  academicPeriodId: string | null;
  periodFrom: string;
  periodTo: string;
  totalHours: number;
  totalAmount: number;
  status: FeeStatus;
  confirmedAt: string | null;
  claimedAt: string | null;
  paidAt: string | null;
  lines: FeeLine[];
  /** The teacher's matricule, and when the sheet was made and sent to him. */
  employeeNumber?: string | null;
  createdAt?: string | null;
}

export const FEE_KIND: Record<FeeKind, { label: string; unit: 'h' | 'étudiant' | 'soutenance' }> = {
  TEACHING_DAY: { label: 'Enseignement du jour', unit: 'h' },
  TEACHING_DAY_EXTRA: { label: 'Heures supplémentaires du jour', unit: 'h' },
  TEACHING_EVENING: { label: 'Enseignement du soir', unit: 'h' },
  INVIGILATION_DAY: { label: 'Surveillance du jour', unit: 'h' },
  INVIGILATION_EVENING: { label: 'Surveillance du soir', unit: 'h' },
  SUPERVISION: { label: 'Encadrement PFE', unit: 'étudiant' },
  JURY: { label: 'Jury PFE (président ou membre)', unit: 'soutenance' },
  REPORTER: { label: 'Rapporteur PFE', unit: 'soutenance' },
};

export const FEE_STATUS: Record<FeeStatus, { label: string; badge: string }> = {
  PENDING: { label: "En attente de l'enseignant", badge: 'badge-info' },
  CONFIRMED: { label: 'Confirmée, à payer', badge: 'badge-warning' },
  CLAIMED: { label: 'Réclamation', badge: 'badge-danger' },
  PAID: { label: 'Payée', badge: 'badge-success' },
  CANCELLED: { label: 'Annulée', badge: '' },
};

/** A sheet's lines grouped by kind, in the order of the état de réalisation: teaching, invigilation, PFE, juries. */
export function linesByKind(lines: FeeLine[]): { kind: FeeKind; quantity: number; amount: number; lines: FeeLine[] }[] {
  return (Object.keys(FEE_KIND) as FeeKind[])
    .map((kind) => {
      const ofKind = lines.filter((l) => l.kind === kind);
      return {
        kind,
        quantity: roundFee(ofKind.reduce((sum, l) => sum + l.quantity, 0)),
        amount: roundFee(ofKind.reduce((sum, l) => sum + l.amount, 0)),
        lines: ofKind,
      };
    })
    .filter((group) => group.lines.length > 0);
}

/** The total of some lines, in TND. */
export function feeTotal(lines: Pick<FeeLine, 'amount'>[]): number {
  return roundFee(lines.reduce((sum, l) => sum + l.amount, 0));
}

/** Rounds to the millime (3 decimals), so sums of TND amounts stay exact. */
export function roundFee(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** The unit of a kind of work for a quantity: "h", "étudiant" or "étudiants", "soutenance" or "soutenances". */
export function feeUnit(kind: FeeKind, quantity: number): string {
  const unit = FEE_KIND[kind].unit;
  return unit !== 'h' && quantity > 1 ? unit + 's' : unit;
}
