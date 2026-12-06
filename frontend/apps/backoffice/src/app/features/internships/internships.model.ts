import { PersonInfo } from '@edu/core';

/** The company supervisor (encadrant professionnel) of an internship. */
export interface CompanySupervisor {
  firstName: string | null;
  lastName: string | null;
  position: string | null;
  email: string | null;
  phone: string | null;
}

export interface InternshipHistory {
  fromStatus: string | null;
  toStatus: string;
  comment: string | null;
  at: string | null;
}

/** An internship request (GET /api/stages/internships). */
export interface Internship {
  id: string;
  recordNumber?: number | null;
  referenceNumber: string;
  title: string;
  objectives: string | null;
  studentId: string;
  studentName: string | null;
  matricule: string | null;
  companyId: string;
  companyName: string;
  companySupervisor: string | null;
  supervisor: CompanySupervisor | null;
  startDate: string;
  endDate: string;
  status: string;
  natureId: string;
  natureCode: string;
  nature: { fr: string | null };
  requiresDefense: boolean;
  campaignId: string | null;
  campaignName: string | null;
  yearNumber: number | null;
  academicSupervisorId: string | null;
  academicSupervisorName: string | null;
  followUpTeacherId: string | null;
  followUpTeacherName: string | null;
  authorizationRequestedAt: string | null;
  refusalReason: string | null;
  history: InternshipHistory[];
  documents: InternshipDocument[];
}

/** A file uploaded for an internship (by the student or the office). */
export interface InternshipDocument {
  id: string;
  documentType: string;
  fileId: string;
  createdAt: string | null;
}

/** One line of the documents of an internship: its kind, whether the internship's type requires it, the file. */
export interface DocumentRow {
  type: 'REPORT' | 'CERTIFICATE' | 'AGREEMENT';
  label: string;
  required: boolean;
  document: InternshipDocument | null;
}

/** The report, certificate and agreement of an internship, with the ones its type requires. */
export function documentRows(
  nature: Pick<InternshipNature, 'requiresReport' | 'requiresCertificate'> | null | undefined,
  documents: InternshipDocument[],
): DocumentRow[] {
  const find = (type: string) =>
    documents.filter((d) => d.documentType === type).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))[0] ?? null;
  return [
    { type: 'CERTIFICATE', label: 'Attestation de stage', required: nature?.requiresCertificate ?? true, document: find('CERTIFICATE') },
    { type: 'REPORT', label: 'Rapport de stage', required: nature?.requiresReport ?? false, document: find('REPORT') },
    { type: 'AGREEMENT', label: 'Convention de stage', required: false, document: find('AGREEMENT') },
  ];
}

/** The required documents still missing, in words (empty when the internship can be validated). */
export function missingDocuments(rows: DocumentRow[]): string {
  return rows
    .filter((r) => r.required && !r.document)
    .map((r) => (r.type === 'REPORT' ? 'le rapport de stage' : r.type === 'CERTIFICATE' ? 'l’attestation de stage' : 'la convention de stage'))
    .join(' et ');
}

export interface Teacher {
  id: string;
  person: PersonInfo;
  employmentType: 'PERMANENT' | 'VISITING';
  active?: boolean;
}

/** A kind of internship (GET /api/stages/natures): label, whether it ends with a defense, minimum length. */
export interface InternshipNature {
  id: string;
  code: string;
  label: { fr: string | null };
  requiresDefense: boolean;
  minWeeks: number | null;
  /** The student uploads a report. */
  requiresReport: boolean;
  /** The student uploads the internship certificate (attestation). */
  requiresCertificate: boolean;
}

/** The documents a kind of internship asks the student for, in words. */
export function requiredDocuments(n: Pick<InternshipNature, 'requiresReport' | 'requiresCertificate'>): string {
  const docs = [n.requiresReport ? 'Rapport' : null, n.requiresCertificate ? 'Attestation' : null].filter(Boolean);
  return docs.length ? docs.join(' + ') : 'Aucun';
}

/** A request session (GET /api/stages/campaigns): one niveau declares one kind of internship between two dates. */
export interface Campaign {
  id: string;
  recordNumber?: number | null;
  name: string;
  academicYearId: string;
  yearNumber: number;
  natureId: string;
  natureCode: string;
  nature: { fr: string | null };
  opensOn: string;
  closesOn: string;
  state: 'UPCOMING' | 'OPEN' | 'CLOSED';
  requests: number;
}

export interface Company {
  id: string;
  name: string;
}

/** « 1re année », « 2e année »… */
export function yearLabel(n: number | null | undefined): string {
  if (!n) {
    return '—';
  }
  return n === 1 ? '1re année' : `${n}e année`;
}

export const YEAR_OPTIONS = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: yearLabel(n) }));

export const CAMPAIGN_STATE: Record<Campaign['state'], { label: string; badge: string }> = {
  UPCOMING: { label: 'À venir', badge: 'badge-info' },
  OPEN: { label: 'Ouverte', badge: 'badge-success' },
  CLOSED: { label: 'Terminée', badge: 'badge-warning' },
};

/**
 * How many requests each teacher gets when `count` requests are shared out in turn between `teachers` teachers:
 * 150 on 25 gives 6 each, 7 on 3 gives 3, 2, 2.
 */
export function shareOut(count: number, teachers: number): number[] {
  if (teachers <= 0) {
    return [];
  }
  return Array.from({ length: teachers }, (_, i) => Math.floor(count / teachers) + (i < count % teachers ? 1 : 0));
}

/**
 * The first hand-out: the requests go to the teachers in turn (the 1st to the 1st teacher, the 2nd to the 2nd…), as
 * the server would share them. Returns request id → teacher id.
 */
export function roundRobin(internshipIds: string[], teacherIds: string[]): Record<string, string> {
  if (!teacherIds.length) {
    return {};
  }
  return Object.fromEntries(internshipIds.map((id, i) => [id, teacherIds[i % teacherIds.length]]));
}

/** The plan grouped by teacher, in the teachers' order (a teacher may have none after moves). */
export function planByTeacher(plan: Record<string, string>, teacherIds: string[]): Map<string, string[]> {
  const groups = new Map<string, string[]>(teacherIds.map((t) => [t, []]));
  for (const [internshipId, teacherId] of Object.entries(plan)) {
    groups.get(teacherId)?.push(internshipId);
  }
  return groups;
}

/** The internships as a spreadsheet: header, then one line each. */
export function internshipSheet(
  list: Internship[],
  statusLabel: (status: string) => string,
): { header: string[]; rows: (string | number | null)[][] } {
  return {
    header: [
      'Référence',
      'Apprenant',
      'Matricule',
      'Niveau',
      'Type',
      'Session',
      'Sujet',
      'Entreprise',
      'Encadrant professionnel',
      'E-mail encadrant',
      'Téléphone encadrant',
      'Encadrant académique',
      'Enseignant affecté',
      'Début',
      'Fin',
      'Statut',
    ],
    rows: list.map((i) => [
      i.referenceNumber,
      i.studentName,
      i.matricule,
      i.yearNumber ? yearLabel(i.yearNumber) : null,
      i.nature.fr ?? i.natureCode,
      i.campaignName,
      i.title,
      i.companyName,
      i.supervisor ? `${i.supervisor.firstName ?? ''} ${i.supervisor.lastName ?? ''}`.trim() : null,
      i.supervisor?.email ?? null,
      i.supervisor?.phone ?? null,
      i.academicSupervisorName,
      i.followUpTeacherName,
      i.startDate,
      i.endDate,
      statusLabel(i.status),
    ]),
  };
}

/** Text for a CSV cell: quoted when it holds a separator, a quote or a line break. */
export function csvCell(value: string | number | null): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
