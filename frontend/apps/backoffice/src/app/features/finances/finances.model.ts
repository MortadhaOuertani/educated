export interface Installment {
  id: string;
  number: number;
  dueDate: string;
  amount: number;
  paidAmount: number;
  status?: string;
  matricule: string | null;
  studentName: string | null;
  recordNumber?: number | null;
  /** Due after the diploma (payment modes M2, M3…): `monthsAfterGraduation` later. */
  deferred?: boolean;
  monthsAfterGraduation?: number | null;
}

export interface FeeSchedule {
  id: string;
  studyLevelId: string;
  feeType: string;
  amount: number;
  installmentsCount: number;
  active: boolean;
}

/** GET /api/finances/students/{id}/account */
export interface StudentAccount {
  plans: FeePlan[];
  payments: AccountPayment[];
}

export interface FeePlan {
  id: string;
  recordNumber?: number | null;
  enrollmentId?: string | null;
  totalAmount: number;
  paidAmount: number;
  status: string;
  installments: Installment[];
  paymentModeId?: string | null;
  fees?: { feeType: string; amount: number }[];
  scholarshipPercent?: number | null;
  scholarshipAmount?: number | null;
}

export interface AccountPayment {
  id: string;
  recordNumber?: number | null;
  amount: number;
  paidAt: string;
  method: string;
  reference?: string | null;
  receiptNumber: string;
}

export interface PaymentModeOption {
  id: string;
  code: string;
  label: string;
  active: boolean;
}

export interface LevelOption {
  id: string;
  code: string;
}

export const FEE_TYPE: Record<string, string> = {
  REGISTRATION: 'Inscription',
  TUITION: 'Frais de scolarité',
  EXAM: "Frais d'examen",
  DOCUMENT: 'Documents',
  OTHER: 'Autre',
};

export const PAYMENT_METHOD: Record<string, string> = {
  CASH: 'Espèces',
  CHEQUE: 'Chèque',
  BANK_TRANSFER: 'Virement',
  CARD: 'Carte',
  ONLINE: 'En ligne',
};

export const INSTALLMENT_STATUS: Record<string, { label: string; badge: string }> = {
  DUE: { label: 'À payer', badge: 'badge-info' },
  PARTIALLY_PAID: { label: 'Payée en partie', badge: 'badge-warning' },
  PAID: { label: 'Payée', badge: 'badge-success' },
  OVERDUE: { label: 'En retard', badge: 'badge-danger' },
};

/** Amount still due on an installment. */
export function remainingAmount(installment: Pick<Installment, 'amount' | 'paidAmount'>): number {
  return Math.round((installment.amount - installment.paidAmount) * 1000) / 1000;
}

/** What the student still owes on a plan: the total less the bourse, less what was paid. */
export function planRest(plan: FeePlan): number {
  return Math.max(0, Math.round((plan.totalAmount - (plan.scholarshipAmount ?? 0) - plan.paidAmount) * 1000) / 1000);
}

/** What is still due on all plans of an account. */
export function accountBalance(account: StudentAccount): number {
  return Math.round(account.plans.reduce((sum, plan) => sum + planRest(plan), 0) * 1000) / 1000;
}
