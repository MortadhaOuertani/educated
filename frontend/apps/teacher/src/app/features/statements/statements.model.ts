import { JURY_SEAT, PRESENCE, Statement, StatementStatus, StatementSummary, minutesText, roundFee } from '@edu/core';

export { bySemester, semesterRange } from '@edu/core';

/** A pill's colours: ok (green), warn (amber), info (blue), bad (red), muted (grey). */
export type Tone = 'ok' | 'warn' | 'info' | 'bad' | 'muted';

/** A month's state as the teacher reads it, with the colour of its pill and dot. */
export const STATE: Record<StatementStatus, { label: string; tone: Tone }> = {
  OPEN: { label: 'À vérifier', tone: 'info' },
  CLAIMED: { label: 'Réclamation', tone: 'bad' },
  TEACHER_APPROVED: { label: 'Chez la direction', tone: 'warn' },
  APPROVED: { label: 'Approuvé', tone: 'ok' },
};

/** Where a month stands for payment: paid on a day, in the sheet, paid at the end of the semester, or not yet. */
export function payLook(m: Pick<StatementSummary, 'status' | 'payment' | 'paidAt'>): { label: string; tone: Tone } {
  if (m.payment === 'PAID') {
    const day = m.paidAt
      ? new Date(m.paidAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
      : '';
    return { label: day ? `Payé le ${day}` : 'Payé', tone: 'ok' };
  }
  if (m.payment === 'IN_SHEET') {
    return { label: 'Dans la fiche du semestre', tone: 'info' };
  }
  return m.status === 'APPROVED'
    ? { label: 'Payé en fin de semestre', tone: 'info' }
    : { label: 'Pas encore approuvé', tone: 'muted' };
}

/** "2 surveillances · 1 PFE · 1 jury": the month's work beside its sessions. */
export function workNote(m: Pick<StatementSummary, 'invigilations' | 'pfeStudents' | 'juries' | 'claims'>): string {
  const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;
  return [
    m.invigilations > 0 ? plural(m.invigilations, 'surveillance') : '',
    m.pfeStudents > 0 ? `${m.pfeStudents} PFE` : '',
    m.juries > 0 ? plural(m.juries, 'jury') : '',
    m.claims > 0 ? plural(m.claims, 'ligne signalée').replace('lignes signalée', 'lignes signalées') : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** "24 h" or "24 h 30" from hours. */
export function hoursText(hours: number): string {
  return minutesText(Math.round(hours * 60));
}

/** The kind of a line of the month: a session, an invigilation, or internship work (PFE student, jury seat). */
export type WorkKind = 'cours' | 'surv' | 'stage';

export const WORK_KIND: Record<WorkKind, { label: string; tag: string }> = {
  cours: { label: 'Cours', tag: 'hx-tag-cours' },
  surv: { label: 'Surveillance', tag: 'hx-tag-surv' },
  stage: { label: 'Stage', tag: 'hx-tag-stage' },
};

/**
 * A line of the month as the teacher checks it. {@code key} is "TEACHING:<session>", "INVIGILATION:<id>",
 * "SUPERVISION:<internship>" or "DEFENSE:<defense>". Sessions and invigilations are claimed line by line; a PFE
 * student or a jury seat is claimed as a problem on the month.
 */
export interface WorkRow {
  key: string;
  kind: WorkKind;
  date: string;
  title: string;
  sub: string;
  classCode: string | null;
  presence: 'Présent' | 'Absent' | 'Remplacé' | 'À venir' | '—';
  presenceNote: string;
  duration: string;
  amount: number;
  /** What the price column says when there is no amount (included in the charge, not validated yet...). */
  note: string | null;
  /** The teacher's comment when he claimed this line. */
  claimComment: string | null;
}

function time(t: string | null): string {
  return t ? t.slice(0, 5) : '';
}

function span(start: string | null, end: string | null): string {
  return start ? `${time(start)} – ${time(end)}` : '';
}

/** Every line of the month (sessions, invigilations, PFE students, jury seats), by date. */
export function workRows(s: Statement): WorkRow[] {
  const today = new Date().toISOString().slice(0, 10);
  const rows: WorkRow[] = [];
  for (const l of s.sessions) {
    const future = l.date > today;
    const presence = future ? 'À venir' : ((PRESENCE[l.presence ?? ''] ?? '—') as WorkRow['presence']);
    rows.push({
      key: `TEACHING:${l.sessionId}`,
      kind: 'cours',
      date: l.date,
      title: l.subject ?? 'Séance',
      sub: [l.classCode, span(l.startTime, l.endTime), l.evening ? 'soir' : null].filter(Boolean).join(' · '),
      classCode: l.classCode,
      presence,
      presenceNote: future
        ? ''
        : (l.absenceType ?? (l.callConfirmedAt ? `Appel ${time(l.callOpenedAt)} – ${time(l.callConfirmedAt)}` : '')),
      duration: minutesText(l.countedMinutes),
      amount: l.amount ?? 0,
      note: l.payNote,
      claimComment: l.claimComment,
    });
  }
  for (const l of s.invigilations) {
    rows.push({
      key: `INVIGILATION:${l.invigilationId}`,
      kind: 'surv',
      date: l.date,
      title: `Surveillance · ${l.subject ?? 'examen'}`,
      sub: span(l.startTime, l.endTime),
      classCode: null,
      presence: l.date > today ? 'À venir' : 'Présent',
      presenceNote: '',
      duration: minutesText(l.countedMinutes),
      amount: l.amount ?? 0,
      note: l.payNote,
      claimComment: l.claimComment,
    });
  }
  for (const l of s.supervisions) {
    rows.push({
      key: `SUPERVISION:${l.internshipId}`,
      kind: 'stage',
      date: l.approvedOn,
      title: 'Encadrement PFE',
      sub: [l.title, l.studentName].filter(Boolean).join(' · '),
      classCode: null,
      presence: '—',
      presenceNote: 'Stage approuvé',
      duration: '—',
      amount: l.amount,
      note: l.payNote,
      claimComment: null,
    });
  }
  for (const l of s.defenses) {
    rows.push({
      key: `DEFENSE:${l.defenseId}`,
      kind: 'stage',
      date: l.date,
      title: `Jury PFE · ${JURY_SEAT[l.role] ?? l.role}`,
      sub: [l.title, l.startTime ? time(l.startTime) : null].filter(Boolean).join(' · '),
      classCode: null,
      presence: '—',
      presenceNote: 'Soutenance',
      duration: '—',
      amount: l.amount,
      note: l.payNote,
      claimComment: null,
    });
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}

/** The lines of one week (Monday to Sunday), with what they are worth. */
export interface WorkWeek {
  label: string;
  total: number;
  rows: WorkRow[];
}

function monday(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  const day = new Date(y, m - 1, d);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return day;
}

/** The lines by week: "Semaine du 2 au 8 nov.". */
export function weeksOf(rows: WorkRow[]): WorkWeek[] {
  const weeks: WorkWeek[] = [];
  const keys: string[] = [];
  for (const row of rows) {
    const start = monday(row.date);
    const key = start.toDateString();
    let index = keys.indexOf(key);
    if (index < 0) {
      const end = new Date(start);
      end.setDate(end.getDate() + 6);
      const month = end.toLocaleDateString('fr-FR', { month: 'short' });
      // "du 28 sept. au 4 oct." when the week starts in the month before.
      const from =
        start.getMonth() === end.getMonth()
          ? `${start.getDate()}`
          : `${start.getDate()} ${start.toLocaleDateString('fr-FR', { month: 'short' })}`;
      keys.push(key);
      weeks.push({ label: `Semaine du ${from} au ${end.getDate()} ${month}`, total: 0, rows: [] });
      index = weeks.length - 1;
    }
    weeks[index].rows.push(row);
    weeks[index].total = roundFee(weeks[index].total + row.amount);
  }
  return weeks;
}

/** Why a line is wrong (optional), by kind of line, and what can be wrong on the whole month. */
export const LINE_REASONS: Record<WorkKind, string[]> = {
  cours: ['Durée fausse', 'Présence fausse', 'Séance non faite', 'Mauvaise classe', 'Autre'],
  surv: ['Durée fausse', 'Surveillance non faite', 'Autre'],
  stage: ['Montant faux', 'Travail non fait', 'Autre'],
};

export const MONTH_REASONS = [
  'Jury PFE manquant',
  'Encadrement PFE manquant',
  'Surveillance manquante',
  'Séance manquante',
  'Total faux',
  'Autre',
];

/** A line flagged by the teacher, or a problem on the month: an optional reason and what is wrong. */
export interface Flag {
  reason: string | null;
  comment: string;
}

/** "[Durée fausse] la séance a duré 2 h." */
export function flagText(flag: Flag): string {
  return flag.reason ? `[${flag.reason}] ${flag.comment.trim()}` : flag.comment.trim();
}

/**
 * The claim to send: flagged sessions and invigilations as lines; flagged PFE students and jury seats, the problems
 * on the month and the free comment together in the comment.
 */
export function claimRequest(
  flags: Record<string, Flag>,
  issues: Flag[],
  comment: string,
  rows: WorkRow[],
): { lines: { kind: string; sourceId: string; comment: string }[]; comment: string | null } {
  const lines: { kind: string; sourceId: string; comment: string }[] = [];
  const notes: string[] = [];
  for (const [key, flag] of Object.entries(flags)) {
    const [kind, sourceId] = key.split(':');
    if (kind === 'TEACHING' || kind === 'INVIGILATION') {
      lines.push({ kind, sourceId, comment: flagText(flag) });
    } else {
      const row = rows.find((r) => r.key === key);
      notes.push(`${row ? `${row.title} (${row.date})` : 'Stage'} : ${flagText(flag)}`);
    }
  }
  notes.push(...issues.map(flagText));
  if (comment.trim()) {
    notes.push(comment.trim());
  }
  return { lines, comment: notes.length > 0 ? notes.join('\n') : null };
}

/** What the teacher can do with the month, in one sentence. */
export function statusHelp(status: StatementStatus, started = true): string {
  switch (status) {
    case 'OPEN':
      if (!started) {
        return "Ce mois n'a pas encore commencé : vous le vérifierez une fois votre travail fait.";
      }
      return 'Parcourez vos lignes. Signalez celles qui sont fausses, puis validez le mois.';
    case 'CLAIMED':
      return "Votre réclamation est envoyée. L'administration corrige et vous renverra le mois à vérifier.";
    case 'TEACHER_APPROVED':
      return 'Vous avez validé ce mois. Il attend la direction : vous pouvez encore le désapprouver.';
    case 'APPROVED':
      return 'Mois approuvé par la direction : il est payé avec le semestre.';
  }
}

/** The three steps of a month and where it stands: 0 the teacher checks, 1 the direction approves, 2 paid. */
export function stepOf(status: StatementStatus): number {
  return status === 'APPROVED' ? 2 : status === 'TEACHER_APPROVED' ? 1 : 0;
}
