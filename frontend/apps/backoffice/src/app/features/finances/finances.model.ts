export interface Installment {
  id: string;
  number: number;
  dueDate: string;
  amount: number;
  paidAmount: number;
  status?: string;
  matricule: string | null;
  studentName: string | null;
}

export interface TeacherPayment {
  id: string;
  teacherName: string | null;
  periodFrom: string;
  periodTo: string;
  totalHours: number;
  totalAmount: number;
  status: 'PENDING' | 'PAID' | 'CANCELLED';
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
  plans: {
    id: string;
    totalAmount: number;
    paidAmount: number;
    status: string;
    installments: Installment[];
  }[];
  payments: { id: string; amount: number; paidAt: string; method: string; receiptNumber: string }[];
}

export interface LevelOption {
  id: string;
  code: string;
}

export interface TeacherOption {
  id: string;
  person: { firstName: string | null; lastName: string | null };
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

/** What is still due on all plans of an account. */
export function accountBalance(account: StudentAccount): number {
  const due = account.plans.reduce((sum, plan) => sum + plan.totalAmount - plan.paidAmount, 0);
  return Math.round(due * 1000) / 1000;
}
