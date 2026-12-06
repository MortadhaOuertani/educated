import { Tile } from '@edu/ui';

export interface Installment {
  id: string;
  number: number;
  dueDate: string;
  amount: number;
  paidAmount: number;
  status: 'DUE' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE';
}

export interface Account {
  plans: {
    id: string;
    totalAmount: number;
    paidAmount: number;
    status: string;
    installments: Installment[];
    scholarshipAmount?: number | null;
    scholarshipPercent?: number | null;
  }[];
  payments: {
    id: string;
    amount: number;
    paidAt: string;
    method: string;
    reference?: string | null;
    receiptNumber: string;
  }[];
}

export const INSTALLMENT_STATUS: Record<Installment['status'], { label: string; badge: string }> = {
  DUE: { label: 'À payer', badge: 'badge-info' },
  PARTIALLY_PAID: { label: 'Partiellement payée', badge: 'badge-warning' },
  PAID: { label: 'Payée', badge: 'badge-success' },
  OVERDUE: { label: 'En retard', badge: 'badge-danger' },
};

export const PAYMENT_METHOD: Record<string, string> = {
  CASH: 'Espèces',
  CHEQUE: 'Chèque',
  BANK_TRANSFER: 'Virement',
  CARD: 'Carte',
  ONLINE: 'En ligne',
};

/** One tile per installment: paid in green, late in red, partly paid in amber, still to come in grey. */
export function installmentTiles(installments: { number: number; status: string }[]): Tile[] {
  return installments.map((i) => {
    switch (i.status) {
      case 'PAID':
        return { state: 'ok', label: `Échéance ${i.number} payée` };
      case 'OVERDUE':
        return { state: 'bad', label: `Échéance ${i.number} en retard` };
      case 'PARTIALLY_PAID':
        return { state: 'warn', label: `Échéance ${i.number} payée en partie` };
      default:
        return { state: 'empty', label: `Échéance ${i.number} à venir` };
    }
  });
}

/** The sums of an account: fees, bourse, paid, left to pay, and the next installment not fully paid. */
export function accountSums(account: Account): {
  total: number;
  scholarship: number;
  paid: number;
  rest: number;
  next: Installment | null;
} {
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const total = round(account.plans.reduce((t, p) => t + p.totalAmount, 0));
  const scholarship = round(account.plans.reduce((t, p) => t + (p.scholarshipAmount ?? 0), 0));
  const paid = round(account.plans.reduce((t, p) => t + p.paidAmount, 0));
  const next =
    account.plans
      .flatMap((p) => p.installments)
      .filter((i) => i.status !== 'PAID')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null;
  return { total, scholarship, paid, rest: Math.max(0, round(total - scholarship - paid)), next };
}
