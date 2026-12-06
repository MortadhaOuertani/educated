import { LocalizedText } from '@edu/core';

export interface Internship {
  id: string;
  referenceNumber: string;
  title: string;
  startDate: string;
  endDate: string;
  status: string;
  nature: LocalizedText;
  companyName: string;
  academicSupervisorName: string | null;
  refusalReason: string | null;
  documents: { id: string; documentType: string }[];
  history: { toStatus: string; at: string | null }[];
  defense: {
    date: string;
    grade: number | null;
    mention: string | null;
  } | null;
  natureId: string;
  requiresDefense: boolean;
  campaignName: string | null;
  companyId: string;
  objectives: string | null;
  academicSupervisorId: string | null;
  authorizationRequestedAt: string | null;
  supervisor: { firstName: string | null; lastName: string | null; position: string | null; email: string | null; phone: string | null } | null;
}

export interface Options {
  natures: {
    id: string;
    code: string;
    label: LocalizedText;
    requiresDefense: boolean;
    minWeeks: number | null;
    requiresReport: boolean;
    requiresCertificate: boolean;
  }[];
  companies: { id: string; name: string }[];
  defenseSessions: {
    id: string;
    name: string;
    requestsOpenFrom: string | null;
    requestsOpenTo: string | null;
  }[];
  /** The request sessions open today for the student's niveau. */
  openCampaigns: { id: string; name: string; natureId: string; nature: LocalizedText; closesOn: string }[];
  /** Who can be the academic supervisor (permanent or vacataire). */
  teachers: { id: string; name: string; permanent: boolean }[];
  yearNumber: number;
}

/** The steps of an internship, in order, as the student follows them. */
export const INTERNSHIP_STEPS = ['Déclaré', 'Approuvé', 'Autorisé par l’encadrant', 'Soutenance demandée', 'Autorisé à soutenir', 'Soutenu', 'Validé'];

/** How far an internship has gone: the index of its last step reached in INTERNSHIP_STEPS (a refusal stays at 0). */
export function internshipStep(status: string): number {
  switch (status) {
    case 'APPROVED':
      return 1;
    case 'AUTHORIZED_BY_SUPERVISOR':
      return 2;
    case 'DEFENSE_REQUESTED':
      return 3;
    case 'AUTHORIZED_TO_DEFEND':
      return 4;
    case 'DEFENDED':
      return 5;
    case 'VALIDATED':
      return 6;
    default:
      return 0;
  }
}

/** The steps shown for an internship: a PFE goes up to the defense, the others stop once approved. */
export function stepsOf(requiresDefense: boolean): string[] {
  return requiresDefense ? INTERNSHIP_STEPS : ['Déclaré', 'Approuvé'];
}

/** Weeks between two days, the last one included (how the minimum duration is counted). */
export function weeksBetween(start: string, end: string): number {
  if (!start || !end) {
    return 0;
  }
  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1;
  return Math.floor(days / 7);
}

/** One document a kind of internship asks for, and whether the student already uploaded it. */
export interface DocumentToUpload {
  type: 'REPORT' | 'CERTIFICATE';
  label: string;
  uploaded: boolean;
}

/** The documents to upload for an internship: the report and/or the certificate, as its kind requires. */
export function documentsToUpload(
  nature: { requiresReport: boolean; requiresCertificate: boolean } | null | undefined,
  documents: { documentType: string }[],
): DocumentToUpload[] {
  if (!nature) {
    return [];
  }
  const has = (type: string) => documents.some((d) => d.documentType === type);
  const list: DocumentToUpload[] = [];
  if (nature.requiresReport) {
    list.push({ type: 'REPORT', label: 'Rapport de stage', uploaded: has('REPORT') });
  }
  if (nature.requiresCertificate) {
    list.push({ type: 'CERTIFICATE', label: 'Attestation de stage', uploaded: has('CERTIFICATE') });
  }
  return list;
}
