/** Messagerie and actualités, shared by the three portals (see MailController and NewsController). */

export type Role = 'adm' | 'ens' | 'etu';

export const ROLE_LABEL: Record<Role, string> = { adm: 'Administration', ens: 'Enseignant', etu: 'Étudiant' };

/** One choice of the recipient picker: a group (count = its people) or a person. */
export interface PickerOption {
  key: string;
  label: string;
  detail: string | null;
  role: Role;
  count: number;
  person: boolean;
}

export interface PickerSection {
  title: string;
  kind: 'chips' | 'search';
  placeholder: string | null;
  items: PickerOption[];
}

export interface PickerTab {
  id: string;
  label: string;
  sections: PickerSection[];
}

export interface Picker {
  helper: string;
  tabs: PickerTab[];
}

/** How many different people the chosen targets reach. */
export interface Reach {
  total: number;
  staff: number;
  teachers: number;
  students: number;
  duplicates: number;
}

export interface FileView {
  id: string;
  name: string;
  size: number;
  contentType: string;
}

export interface Target {
  key: string;
  label: string;
  meta: string;
  role: Role;
}

export type Box = 'in' | 'sent' | 'drafts';

export interface MailItem {
  id: string;
  box: Box;
  subject: string;
  snippet: string;
  who: string;
  whoRole: Role;
  date: string | null;
  unread: boolean;
  attachments: number;
  recipients: number;
  /** Sent messages: how many recipients opened it. */
  read?: number;
}

/** GET /me/mail/{id}/readers, /me/actualites/{id}/readers: who received it and when each one read it. */
export interface Readers {
  total: number;
  read: number;
  people: { name: string; detail: string | null; role: Role; readAt: string | null }[];
}

export interface Reply {
  id: string;
  fromName: string;
  mine: boolean;
  body: string;
  sentAt: string | null;
  attachments: FileView[];
}

export interface Mail {
  id: string;
  subject: string;
  body: string | null;
  fromName: string;
  fromRole: Role;
  fromDetail: string;
  sentAt: string | null;
  draft: boolean;
  received: boolean;
  canReply: boolean;
  to: Target[];
  attachments: FileView[];
  replies: Reply[];
  replyToId: string | null;
}

export type NewsState = 'DRAFT' | 'SCHEDULED' | 'LIVE' | 'EXPIRED';

export interface Actualite {
  id: string;
  title: string;
  body: string | null;
  status: string;
  state: NewsState;
  startDate: string | null;
  endDate: string | null;
  publishedAt: string | null;
  notifiedAt: string | null;
  notifyRecipients: boolean;
  notificationText: string | null;
  videoUrl: string | null;
  coverImageFileId: string | null;
  coverUrl: string | null;
  attachments: FileView[];
  targets: Target[];
  reach: number;
  authorName: string;
  authorRole: Role;
  mine: boolean;
  republishedAsId: string | null;
  republishedFrom: string | null;
  republishedTo: string | null;
  /** How many of its recipients opened it. */
  views?: number;
}

export const NEWS_STATE: Record<NewsState, string> = {
  DRAFT: 'Brouillon',
  SCHEDULED: 'Programmée',
  LIVE: 'En ligne',
  EXPIRED: 'Expirée',
};

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_LONG = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

/** "2026-12-02" of a local day. */
export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDay(new Date(y, m - 1, d + n));
}

/** Days from a to b ("2026-12-02" → "2026-12-05" is 3). */
export function daysBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

/** "5 déc." (with the year when it is not the given one). */
export function shortDay(iso: string | null, year?: number): string {
  if (!iso) {
    return '';
  }
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const day = d === 1 ? '1er' : String(d);
  return `${day} ${MONTHS[m - 1]}${year !== undefined && y !== year ? ' ' + y : ''}`;
}

/** "Décembre 2026". */
export function monthTitle(iso: string): string {
  const [y, m] = iso.split('-').map(Number);
  const name = MONTHS_LONG[m - 1];
  return name.charAt(0).toUpperCase() + name.slice(1) + ' ' + y;
}

/** The time for today, "hier", or the day: how a message's date reads in a list. */
export function listDate(at: string | null, now = new Date()): string {
  if (!at) {
    return '';
  }
  const date = new Date(at);
  const today = isoDay(now);
  const day = isoDay(date);
  if (day === today) {
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  if (day === addDays(today, -1)) {
    return 'Hier';
  }
  return shortDay(day, now.getFullYear());
}

/** "mer. 2 déc. 2026 à 10:42". */
export function longDate(at: string | null): string {
  if (!at) {
    return '';
  }
  const date = new Date(at);
  return (
    date.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) +
    ' à ' +
    date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  );
}

export function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;
}

/** "1,2 Mo", "820 Ko". */
export function sizeText(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return Math.max(1, Math.round(bytes / 1024)) + ' Ko';
  }
  return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' Mo';
}

export type FileKind = 'image' | 'video' | 'file';

/** The kind, the short tag shown in the file badge ("PDF", "MP4") and its label ("Vidéo MP4"). */
export function fileInfo(f: Pick<FileView, 'name' | 'contentType'>): { kind: FileKind; tag: string; label: string } {
  const ext = (f.name.split('.').pop() ?? '').toLowerCase();
  const type = f.contentType ?? '';
  const tag = ext ? ext.toUpperCase().slice(0, 4) : 'FICH';
  if (type.startsWith('image/')) {
    return { kind: 'image', tag, label: 'Image ' + tag };
  }
  if (type.startsWith('video/')) {
    return { kind: 'video', tag, label: 'Vidéo ' + tag };
  }
  const labels: Record<string, string> = {
    pdf: 'PDF',
    doc: 'Word',
    docx: 'Word',
    xls: 'Excel',
    xlsx: 'Excel',
    ppt: 'PowerPoint',
    pptx: 'PowerPoint',
    zip: 'Archive ZIP',
    txt: 'Texte',
  };
  return { kind: 'file', tag, label: labels[ext] ?? 'Fichier' };
}

/** The tone class of a file badge. */
export function fileTone(f: Pick<FileView, 'name' | 'contentType'>): string {
  const { kind, tag } = fileInfo(f);
  if (kind !== 'file') {
    return 'mx-ft-' + kind;
  }
  if (tag === 'PDF') {
    return 'mx-ft-pdf';
  }
  if (tag.startsWith('XLS')) {
    return 'mx-ft-xls';
  }
  if (tag.startsWith('PPT')) {
    return 'mx-ft-ppt';
  }
  return 'mx-ft-doc';
}

/** The video id of a YouTube link (youtube.com/watch?v=…, youtu.be/…, /shorts/…, /embed/…), or null. */
export function youtubeId(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }
  const match = url
    .trim()
    .match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
  return match ? match[1] : null;
}

/** "Personnel 6 · Enseignants 12 · Étudiants 36". */
export function reachBreakdown(r: Reach): string {
  const parts: string[] = [];
  if (r.staff) {
    parts.push(plural(r.staff, 'membre du personnel', 'membres du personnel'));
  }
  if (r.teachers) {
    parts.push(plural(r.teachers, 'enseignant', 'enseignants'));
  }
  if (r.students) {
    parts.push(plural(r.students, 'étudiant', 'étudiants'));
  }
  return parts.join(' · ');
}

/** Where an actualité's period stands: what the bar fills and what the line under it says. */
export function periodProgress(n: Pick<Actualite, 'startDate' | 'endDate' | 'state'>, today: string): { pct: number; text: string } {
  if (!n.startDate || !n.endDate) {
    return { pct: 0, text: 'Période à choisir' };
  }
  const total = daysBetween(n.startDate, n.endDate) + 1;
  if (n.state === 'SCHEDULED' || today < n.startDate) {
    const d = daysBetween(today, n.startDate);
    return { pct: 0, text: d === 1 ? 'Commence demain' : `Commence dans ${d} jours` };
  }
  if (today > n.endDate) {
    const d = daysBetween(n.endDate, today);
    return { pct: 100, text: d === 1 ? 'Terminée hier' : `Terminée il y a ${d} jours` };
  }
  const done = daysBetween(n.startDate, today) + 1;
  const left = daysBetween(today, n.endDate);
  return {
    pct: Math.round((done / total) * 100),
    text: left === 0 ? 'Dernier jour' : left === 1 ? 'Encore 1 jour' : `Encore ${left} jours`,
  };
}

/** The state an actualité will have with these dates, published today. */
export function stateFor(from: string, to: string, today: string): NewsState {
  if (from > today) {
    return 'SCHEDULED';
  }
  return to < today ? 'EXPIRED' : 'LIVE';
}

/** Lower case without accents, for searching. */
export function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}
