import { LocalizedText } from '@edu/core';

export interface Kinship {
  code: string;
  label: LocalizedText;
}

export interface Sanction {
  id: string;
  sanctionType: string;
  reason: string;
  incidentDate: string | null;
  startDate: string | null;
  endDate: string | null;
  notifyGuardians?: boolean;
}

/** GET /api/assiduite/students/{id}/absences */
export interface StudentAbsences {
  absences: {
    recordId: string;
    date: string;
    startTime: string;
    subjectName: string | null;
    status: 'ABSENT' | 'LATE';
    lateMinutes: number | null;
    justified: boolean;
  }[];
  statistics: {
    teachingAssignmentId: string;
    subjectName: string | null;
    sessions: number;
    unjustifiedAbsences: number;
    absencePercent: number;
    level: string;
  }[];
}

export const SANCTION_TYPE: Record<string, string> = {
  WARNING: 'Avertissement',
  BLAME: 'Blâme',
  TEMPORARY_EXCLUSION: 'Exclusion temporaire',
  DEFINITIVE_EXCLUSION: 'Exclusion définitive',
};

export const RISK_LEVEL: Record<string, { label: string; badge: string }> = {
  OK: { label: 'Normal', badge: 'badge-success' },
  AT_RISK: { label: 'À risque', badge: 'badge-warning' },
  CRITICAL: { label: 'Critique', badge: 'badge-danger' },
};

/** GET /api/finances/students/{id}/account: the fee plans (one per enrollment) and the payments received. */
export interface StudentAccount {
  plans: {
    id: string;
    enrollmentId: string | null;
    totalAmount: number;
    paidAmount: number;
    status: string;
    paymentModeId: string | null;
    installments: {
      id: string;
      number: number;
      dueDate: string | null;
      amount: number;
      paidAmount: number;
      status: string;
      deferred: boolean;
    }[];
    fees: { feeType: string; amount: number }[];
    /** Bourse: the share granted by the administration and its amount. */
    scholarshipPercent: number;
    scholarshipAmount: number;
  }[];
  payments: {
    id: string;
    amount: number;
    paidAt: string;
    method: string;
    reference: string | null;
    receiptNumber: string | null;
  }[];
}

/** GET /api/stages/internships?studentId=: the student's internships. */
export interface StudentInternship {
  id: string;
  referenceNumber: string | null;
  title: string | null;
  startDate: string | null;
  endDate: string | null;
  status: string;
  nature: LocalizedText | null;
  companyName: string | null;
  companySupervisor: string | null;
  academicSupervisorName: string | null;
  refusalReason: string | null;
  defense: { date?: string | null; grade?: number | null; mention?: string | null } | null;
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

export const INSTALLMENT_STATUS: Record<string, { label: string; tone: 'info' | 'warning' | 'success' | 'danger' }> = {
  DUE: { label: 'À payer', tone: 'info' },
  PARTIALLY_PAID: { label: 'Payée en partie', tone: 'warning' },
  PAID: { label: 'Payée', tone: 'success' },
  OVERDUE: { label: 'En retard', tone: 'danger' },
};
