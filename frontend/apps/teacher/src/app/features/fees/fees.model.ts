import { FeeLine, FeeSheet, JURY_SEAT, Statement, StatementSummary, minutesText, roundFee } from '@edu/core';

/** A semester of the current year (GET /teacher/periods). */
export interface TeacherPeriod {
  id: string;
  code: string;
  name: string;
  orderIndex: number;
  startDate: string;
  endDate: string;
}

/** GET /teacher/fees: the semester's paid work so far, and all the teacher's sheets (newest first). */
export interface MyFees {
  work: FeeLine[];
  sheets: FeeSheet[];
}

/** The sheet of this semester waiting for the teacher's answer, if any (sheets made before the monthly approvals). */
export function sheetToCheck(sheets: FeeSheet[], periodId: string): FeeSheet | null {
  return sheets.find((s) => s.academicPeriodId === periodId && s.status === 'PENDING') ?? null;
}

/** What the teacher is paid for, one point per line, from his status. */
export function payRule(permanent: boolean, chargeHours: number | null = null): string[] {
  return permanent
    ? [
        chargeHours
          ? `Heures de jour : incluses dans votre salaire jusqu’à votre charge de ${minutesText(Math.round(chargeHours * 60))} par semestre, payées au-delà`
          : 'Heures de jour : incluses dans votre salaire jusqu’à la charge de votre grade, payées au-delà',
        'Chaque heure enseignée le soir',
        'Surveillances et jurys du soir',
        'Chaque étudiant PFE au-delà du nombre de votre grade',
      ]
    : [
        'Chaque heure enseignée, jour ou soir',
        'Chaque surveillance d’examen',
        'Chaque étudiant PFE encadré',
        'Chaque jury de soutenance',
      ];
}

/** Where a month of the semester stands, as its card says it, with the tone of its pill. */
export function monthState(
  summary: StatementSummary | undefined,
  future: boolean,
): { label: string; tone: 'ok' | 'warn' | 'info' | 'bad' | 'muted' } {
  if (future) {
    return { label: 'À venir', tone: 'muted' };
  }
  if (!summary) {
    return { label: 'Aucune séance', tone: 'muted' };
  }
  if (summary.payment === 'PAID') {
    const day = summary.paidAt
      ? new Date(summary.paidAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
      : '';
    return { label: `Payé ${day ? 'le ' + day : ''}`.trim(), tone: 'ok' };
  }
  if (summary.payment === 'IN_SHEET') {
    return { label: 'Dans la fiche', tone: 'info' };
  }
  switch (summary.status) {
    case 'APPROVED':
      return { label: 'Approuvé', tone: 'ok' };
    case 'TEACHER_APPROVED':
      return { label: 'Chez la direction', tone: 'warn' };
    case 'CLAIMED':
      return { label: 'Réclamation', tone: 'bad' };
    default:
      return { label: 'À valider', tone: 'warn' };
  }
}

/** A line of a group: a session, an invigilation, a PFE student or a jury seat, and its price or why it is free. */
export interface PayLine {
  date: string;
  title: string;
  sub: string;
  quantity: string;
  amount: number;
  note: string | null;
  /**
   * Only for a vacataire who became permanent: how the line was paid, as a vacataire (before his contract's Monday,
   * paid apart) or as a permanent teacher.
   */
  contract?: 'Vacataire' | 'Permanent';
}

/**
 * For a vacataire who became permanent: "Vacataire" for work before his contract's Monday, "Permanent" from it.
 * Nothing for any other teacher.
 */
export function contractOf(
  s: Pick<Statement, 'permanent' | 'permanentSince'>,
  date: string,
): 'Vacataire' | 'Permanent' | undefined {
  if (!s.permanent || !s.permanentSince) {
    return undefined;
  }
  return date < s.permanentSince ? 'Vacataire' : 'Permanent';
}

/** The month's work of one kind, with its total; {@code empty} says what is missing when it has no line. */
export interface PayGroup {
  id: 'day' | 'evening' | 'invigilation' | 'supervision' | 'jury';
  label: string;
  colour: string;
  quantity: string;
  rate: string;
  amount: number;
  lines: PayLine[];
  empty: string;
}

function time(t: string | null): string {
  return t ? t.slice(0, 5) : '';
}

function money(n: number): string {
  return n.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
}

function count(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}

/**
 * The month's work by kind (day teaching, evening teaching, invigilations, PFE students, juries), each line with its
 * amount, or why it is not paid apart (a permanent teacher's day hours included in his charge, hours not validated,
 * a session to come). Every kind is there, empty ones too, so the teacher sees what he was not paid for.
 */
export function groupsOf(s: Statement): PayGroup[] {
  const today = new Date().toISOString().slice(0, 10);
  const done = s.sessions.filter((l) => l.date <= today && l.presence !== 'ABSENT');
  const sessionLine = (l: Statement['sessions'][number]): PayLine => ({
    date: l.date,
    title: l.subject ?? 'Séance',
    sub: [l.classCode, `${time(l.startTime)} – ${time(l.endTime)}`].filter(Boolean).join(' · '),
    quantity: minutesText(l.countedMinutes),
    amount: l.amount ?? 0,
    note: l.payNote,
  });
  const minutes = (list: { countedMinutes: number | null }[]) => list.reduce((n, l) => n + (l.countedMinutes ?? 0), 0);
  const sum = (list: { amount: number | null }[]) => roundFee(list.reduce((n, l) => n + (l.amount ?? 0), 0));
  const rateOf = (list: { rate: number | null }[], unit: string) => {
    const rate = list.find((l) => l.rate !== null)?.rate;
    return rate ? `${money(rate)} TND / ${unit}` : '';
  };

  const day = done.filter((l) => !l.evening);
  const extra = day.filter((l) => (l.amount ?? 0) > 0);
  const evening = done.filter((l) => l.evening);
  const watched = s.invigilations.filter((l) => l.date <= today);
  const groups: PayGroup[] = [
    {
      id: 'day',
      label: 'Enseignement du jour',
      colour: '#2C5AD6',
      quantity: minutesText(minutes(day)),
      rate:
        s.permanent && s.chargeHours
          ? extra.length > 0
            ? `Charge de ${minutesText(Math.round(s.chargeHours * 60))} atteinte : heures au-delà payées ${rateOf(extra, 'h')}`
            : `Inclus dans votre charge (${minutesText(Math.round(s.chargeDone * 60))} / ${minutesText(Math.round(s.chargeHours * 60))})`
          : s.permanent
            ? 'Compris dans le salaire'
            : rateOf(day, 'h'),
      amount: sum(day),
      lines: day.map(sessionLine),
      empty: 'Aucune séance de jour ce mois-ci.',
    },
    {
      id: 'evening',
      label: 'Enseignement du soir',
      colour: '#7B9BEE',
      quantity: minutesText(minutes(evening)),
      rate: rateOf(evening, 'h'),
      amount: sum(evening),
      lines: evening.map(sessionLine),
      empty: 'Aucune séance du soir ce mois-ci.',
    },
    {
      id: 'invigilation',
      label: 'Surveillances',
      colour: '#B4C6F5',
      quantity: minutesText(minutes(watched)),
      rate:
        rateOf(watched, 'h') ||
        (s.permanent && watched.length > 0 ? 'Surveillances de jour comprises dans le salaire' : ''),
      amount: sum(watched),
      lines: watched.map((l) => ({
        date: l.date,
        title: `Surveillance · ${l.subject ?? 'examen'}`,
        sub: l.startTime ? `${time(l.startTime)} – ${time(l.endTime)}` : '',
        quantity: minutesText(l.countedMinutes),
        amount: l.amount ?? 0,
        note: l.payNote,
      })),
      empty: 'Aucune surveillance d’examen ce mois-ci.',
    },
    {
      id: 'supervision',
      label: 'Encadrement PFE',
      colour: '#D98A2B',
      quantity: count(s.supervisions.length, 'étudiant'),
      rate: rateOf(s.supervisions, 'étudiant'),
      amount: sum(s.supervisions),
      lines: s.supervisions.map((l) => ({
        date: l.approvedOn,
        title: l.title ?? 'Encadrement PFE',
        sub: l.studentName ?? '',
        quantity: '1 étudiant',
        amount: l.amount,
        note: l.payNote,
      })),
      empty: 'Aucun stage PFE approuvé ce mois-ci.',
    },
    {
      id: 'jury',
      label: 'Jurys de soutenance',
      colour: '#EBB872',
      quantity: count(s.defenses.length, 'soutenance'),
      rate: rateOf(s.defenses, 'soutenance'),
      amount: sum(s.defenses),
      lines: s.defenses.map((l) => ({
        date: l.date,
        title: `${JURY_SEAT[l.role] ?? l.role}`,
        sub: l.title ?? '',
        quantity: '1 soutenance',
        amount: l.amount,
        note: l.payNote,
      })),
      empty: 'Aucun jury de soutenance ce mois-ci.',
    },
  ];
  // Each line says how it was paid; the label says what "Payé comme vacataire" said.
  return groups.map((g) => ({
    ...g,
    lines: g.lines.map((l) => ({
      ...l,
      contract: contractOf(s, l.date),
      note: l.note?.startsWith('Payé comme vacataire') ? null : l.note,
    })),
  }));
}
