/** Module Réunions, shared by the back office and the teacher portal (see ReunionsController). */

export type MeetingCategory = 'GOVERNANCE' | 'ACADEMIC' | 'ADMINISTRATIVE' | 'OTHER';
export type LocationKind = 'ROOM' | 'OFFICE' | 'LAB' | 'REMOTE';
export type MeetingStatus = 'SCHEDULED' | 'POSTPONED' | 'CANCELLED' | 'HELD';
export type Recurrence = 'NONE' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM';
export type ParticipantResponse = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'UNAVAILABLE';
export type Attendance = 'PRESENT' | 'ABSENT' | 'EXCUSED';
export type MinutesStatus = 'DRAFT' | 'IN_REVIEW' | 'VALIDATED' | 'PUBLISHED';
export type EntryKind = 'POINT' | 'OBSERVATION' | 'RECOMMENDATION' | 'ACHIEVEMENT';
export type ReviewVerdict = 'APPROVED' | 'CHANGES_REQUESTED';
export type DecisionStatus = 'PENDING' | 'VALIDATED' | 'IMPLEMENTED';
export type ActionPriority = 'HIGH' | 'MEDIUM' | 'LOW';
export type ActionStatus = 'TODO' | 'IN_PROGRESS' | 'DONE' | 'BLOCKED' | 'POSTPONED';

export interface MeetingType {
  id: string;
  recordNumber: number;
  code: string;
  label: string;
  category: MeetingCategory;
  frequencyHint: string | null;
  participantsHint: string | null;
  retentionYears: number | null;
  active: boolean;
}

export interface StructuralProject {
  id: string;
  recordNumber: number;
  code: string;
  name: string;
  description: string | null;
  ownerUserId: string | null;
  ownerName: string | null;
  active: boolean;
}

export interface RaaTag {
  id: string;
  recordNumber: number;
  label: string;
  description: string | null;
  active: boolean;
}

export interface Department {
  id: string;
  code: string;
  name: string;
}

export interface MeetingRow {
  id: string;
  recordNumber: number;
  title: string;
  typeId: string;
  typeCode: string;
  typeLabel: string;
  category: MeetingCategory;
  meetingDate: string;
  startsAt: string;
  endsAt: string;
  locationKind: LocationKind;
  location: string;
  videoLink: string | null;
  status: MeetingStatus;
  organizerUserId: string;
  organizerName: string;
  writerUserId: string | null;
  writerName: string | null;
  projectId: string | null;
  projectName: string | null;
  departmentId: string | null;
  departmentName: string | null;
  academicYearId: string | null;
  confidential: boolean;
  seriesId: string | null;
  recurrence: Recurrence;
  myRole: 'ORGANIZER' | 'WRITER' | 'PARTICIPANT' | null;
  myResponse: ParticipantResponse | null;
  minutesStatus: MinutesStatus | null;
  participants: number;
  accepted: number;
  declined: number;
  present: number;
}

export interface Participant {
  id: string;
  userId: string | null;
  name: string;
  kind: 'adm' | 'ens' | 'etu' | 'ext';
  email: string | null;
  required: boolean;
  response: ParticipantResponse;
  responseNote: string | null;
  respondedAt: string | null;
  attendance: Attendance | null;
  absenceReason: string | null;
}

export interface AgendaItem {
  id: string;
  position: number;
  title: string;
  presenterUserId: string | null;
  presenterName: string | null;
  durationMinutes: number | null;
  notes: string | null;
}

export interface DocumentVersion {
  id: string;
  versionNumber: number;
  fileName: string;
  contentType: string | null;
  sizeBytes: number | null;
  createdAt: string;
  addedBy: string | null;
}

export interface MeetingDocument {
  documentKey: string;
  title: string;
  agendaItemId: string | null;
  confidential: boolean;
  versions: DocumentVersion[];
}

export interface MinutesEntry {
  id: string | null;
  kind: EntryKind;
  agendaItemId: string | null;
  text: string;
  tagIds: string[];
  tags?: string[];
}

export interface MinutesReview {
  id: string;
  userId: string;
  name: string;
  minutesVersion: number;
  verdict: ReviewVerdict;
  comment: string | null;
  createdAt: string;
}

export interface Minutes {
  id: string;
  status: MinutesStatus;
  versionNumber: number;
  summary: string | null;
  submittedAt: string | null;
  validatedAt: string | null;
  validatedBy: string | null;
  publishedAt: string | null;
  writerName: string | null;
  entries: MinutesEntry[];
  reviews: MinutesReview[];
  reviewedByMe: boolean;
}

export interface Decision {
  id: string;
  meetingId: string;
  meetingTitle: string;
  meetingDate: string;
  text: string;
  decidedOn: string;
  status: DecisionStatus;
  projectId: string | null;
  projectName: string | null;
  tagIds: string[];
  tags: string[];
  pendingDays: number;
}

export interface MeetingAction {
  id: string;
  meetingId: string;
  meetingTitle: string;
  meetingDate: string;
  decisionId: string | null;
  decisionText: string | null;
  projectId: string | null;
  projectName: string | null;
  description: string;
  ownerUserId: string;
  ownerName: string;
  dueDate: string;
  priority: ActionPriority;
  status: ActionStatus;
  overdue: boolean;
  ageDays: number;
  followUpMeetingId: string | null;
  followUpTitle: string | null;
  followUpDate: string | null;
  tagIds: string[];
  tags: string[];
  createdAt: string;
  completedAt: string | null;
}

export interface ActionEvent {
  id: string;
  kind: 'CREATED' | 'OWNER' | 'DUE_DATE' | 'STATUS' | 'PRIORITY' | 'COMMENT' | 'CARRIED_OVER';
  oldValue: string | null;
  newValue: string | null;
  comment: string | null;
  fileId: string | null;
  fileName: string | null;
  meetingId: string | null;
  by: string | null;
  createdAt: string;
}

export interface LogLine {
  id: string;
  operation: string;
  detail: string | null;
  by: string | null;
  createdAt: string;
}

export interface MeetingFlags {
  canManage: boolean;
  canWriteMinutes: boolean;
  canValidateMinutes: boolean;
  canReview: boolean;
  canManageDecisions: boolean;
  canManageActions: boolean;
  isParticipant: boolean;
  canSeeConfidentialDocuments: boolean;
  seriesSize: number;
}

export interface MeetingDetail {
  meeting: MeetingRow;
  purpose: string | null;
  roomId: string | null;
  locationDetail: string | null;
  cancelReason: string | null;
  externalSource: string | null;
  participants: Participant[];
  agenda: AgendaItem[];
  documents: MeetingDocument[];
  minutes: Minutes | null;
  decisions: Decision[];
  actions: MeetingAction[];
  carriedOver: MeetingAction[];
  history: LogLine[];
  flags: MeetingFlags;
}

export interface Dashboard {
  upcoming: MeetingRow[];
  past: MeetingRow[];
  organised: number;
  invited: number;
  toAnswer: MeetingRow[];
  minutesToWrite: MeetingRow[];
  minutesToReview: MeetingRow[];
  myActions: MeetingAction[];
  overdueActions: number;
}

export interface Group {
  key: string;
  label: string;
  meetings: number;
  held: number;
  published: number;
  pendingDecisions: number;
  openActions: number;
  overdueActions: number;
}

export interface Governance {
  lateMinutes: { meeting: MeetingRow; minutesStatus: MinutesStatus | null; days: number }[];
  pendingDecisions: Decision[];
  openActions: MeetingAction[];
  byType: Group[];
  byDepartment: Group[];
  byOrganizer: Group[];
  byProject: Group[];
}

export const CATEGORY_LABEL: Record<MeetingCategory, string> = {
  GOVERNANCE: 'Gouvernance et pilotage',
  ACADEMIC: 'Académique',
  ADMINISTRATIVE: 'Administratif',
  OTHER: 'Autre',
};

export const LOCATION_LABEL: Record<LocationKind, string> = {
  ROOM: 'Salle',
  OFFICE: 'Bureau',
  LAB: 'Laboratoire',
  REMOTE: 'À distance',
};

export const STATUS_LABEL: Record<MeetingStatus, string> = {
  SCHEDULED: 'Planifiée',
  POSTPONED: 'Reportée',
  CANCELLED: 'Annulée',
  HELD: 'Tenue',
};

export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  NONE: 'Une seule fois',
  WEEKLY: 'Chaque semaine',
  MONTHLY: 'Chaque mois',
  CUSTOM: 'Dates choisies',
};

export const RESPONSE_LABEL: Record<ParticipantResponse, string> = {
  PENDING: 'En attente',
  ACCEPTED: 'Confirmé',
  DECLINED: 'Refusé',
  UNAVAILABLE: 'Indisponible',
};

export const ATTENDANCE_LABEL: Record<Attendance, string> = {
  PRESENT: 'Présent',
  ABSENT: 'Absent',
  EXCUSED: 'Excusé',
};

export const MINUTES_LABEL: Record<MinutesStatus, string> = {
  DRAFT: 'Brouillon',
  IN_REVIEW: 'En validation',
  VALIDATED: 'Validé',
  PUBLISHED: 'Publié',
};

export const ENTRY_LABEL: Record<EntryKind, string> = {
  POINT: 'Point',
  OBSERVATION: 'Observation',
  RECOMMENDATION: 'Recommandation',
  ACHIEVEMENT: 'Réalisation',
};

export const DECISION_LABEL: Record<DecisionStatus, string> = {
  PENDING: 'En attente',
  VALIDATED: 'Validée',
  IMPLEMENTED: 'Mise en œuvre',
};

export const PRIORITY_LABEL: Record<ActionPriority, string> = { HIGH: 'Haute', MEDIUM: 'Moyenne', LOW: 'Basse' };

export const ACTION_LABEL: Record<ActionStatus, string> = {
  TODO: 'À faire',
  IN_PROGRESS: 'En cours',
  DONE: 'Terminée',
  BLOCKED: 'Bloquée',
  POSTPONED: 'Reportée',
};

export const KIND_LABEL: Record<Participant['kind'], string> = {
  adm: 'Personnel',
  ens: 'Enseignant',
  etu: 'Étudiant',
  ext: 'Invité externe',
};

/** The badge colour of a state. */
export function statusTone(status: MeetingStatus): string {
  return { SCHEDULED: 'badge-info', POSTPONED: 'badge-warning', CANCELLED: 'badge-danger', HELD: 'badge-success' }[
    status
  ];
}

export function minutesTone(status: MinutesStatus | null): string {
  if (!status) {
    return '';
  }
  return { DRAFT: '', IN_REVIEW: 'badge-warning', VALIDATED: 'badge-info', PUBLISHED: 'badge-success' }[status];
}

export function responseTone(response: ParticipantResponse): string {
  return { PENDING: '', ACCEPTED: 'badge-success', DECLINED: 'badge-danger', UNAVAILABLE: 'badge-warning' }[response];
}

export function actionTone(a: { status: ActionStatus; overdue: boolean }): string {
  if (a.overdue) {
    return 'badge-danger';
  }
  return { TODO: '', IN_PROGRESS: 'badge-info', DONE: 'badge-success', BLOCKED: 'badge-danger', POSTPONED: 'badge-warning' }[
    a.status
  ];
}

export function decisionTone(status: DecisionStatus): string {
  return { PENDING: 'badge-warning', VALIDATED: 'badge-info', IMPLEMENTED: 'badge-success' }[status];
}

/** "09:00:00" → "09h00". */
export function hhmm(time: string | null | undefined): string {
  return time ? time.slice(0, 5).replace(':', 'h') : '';
}

/** "2027-01-12" → "mar. 12 janv. 2027". */
export function day(date: string | null | undefined): string {
  if (!date) {
    return '';
  }
  return new Date(date + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** "mar. 12 janv. 2027 · 09h00 – 10h30". */
export function when(m: Pick<MeetingRow, 'meetingDate' | 'startsAt' | 'endsAt'>): string {
  return `${day(m.meetingDate)} · ${hhmm(m.startsAt)} – ${hhmm(m.endsAt)}`;
}

/** The size of a file in Ko or Mo. */
export function size(bytes: number | null | undefined): string {
  if (!bytes) {
    return '';
  }
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} Ko` : `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
}

/** Saves a file the browser received (CSV, Word, .ics). */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

/** The query of the meeting lists, without empty values. */
export function query(values: Record<string, string | null | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(values)) {
    if (v) {
      out[k] = v;
    }
  }
  return out;
}

/** What a line of an action's history says. */
export function eventText(e: ActionEvent): string {
  const status = (v: string | null) => (v ? (ACTION_LABEL[v as ActionStatus] ?? v) : '');
  const priority = (v: string | null) => (v ? (PRIORITY_LABEL[v as ActionPriority] ?? v) : '');
  switch (e.kind) {
    case 'CREATED':
      return `Action créée, confiée à ${e.newValue ?? ''}`;
    case 'OWNER':
      return `Responsable : ${e.oldValue ?? ''} → ${e.newValue ?? ''}`;
    case 'DUE_DATE':
      return `Échéance : ${day(e.oldValue)} → ${day(e.newValue)}`;
    case 'STATUS':
      return `Statut : ${status(e.oldValue)} → ${status(e.newValue)}`;
    case 'PRIORITY':
      return `Priorité : ${priority(e.oldValue)} → ${priority(e.newValue)}`;
    case 'CARRIED_OVER':
      return `Reportée de « ${e.oldValue ?? ''} » vers « ${e.newValue ?? ''} »`;
    default:
      return 'Commentaire';
  }
}
