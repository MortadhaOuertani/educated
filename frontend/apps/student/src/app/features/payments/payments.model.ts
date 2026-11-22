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
  }[];
  payments: {
    id: string;
    amount: number;
    paidAt: string;
    method: string;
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
