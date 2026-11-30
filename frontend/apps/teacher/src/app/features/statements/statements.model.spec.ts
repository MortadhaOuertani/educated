import { Statement, StatementSummary } from '@edu/core';
import { WorkRow, bySemester, claimRequest, flagText, statusHelp, stepOf, weeksOf, workRows } from './statements.model';

function month(year: number, m: number, totalAmount: number, payment: 'PAID' | null = null): StatementSummary {
  const paidAmount = payment === 'PAID' ? totalAmount : 0;
  return { year, month: m, totalAmount, payment, paidAmount, status: 'APPROVED' } as StatementSummary;
}

function row(key: string, date: string, amount: number, kind: WorkRow['kind'] = 'cours'): WorkRow {
  return { key, kind, date, title: 'Algorithmique', amount } as WorkRow;
}

describe('my monthly statements', () => {
  it('keeps the past months as history, by semester', () => {
    const history = bySemester([
      month(2027, 3, 50),
      month(2027, 2, 30.5),
      month(2026, 10, 100, 'PAID'),
      month(2026, 3, 20, 'PAID'),
    ]);
    expect(history.map((s) => s.name)).toEqual([
      'Semestre 2 · 2026-2027',
      'Semestre 1 · 2026-2027',
      'Semestre 2 · 2025-2026',
    ]);
    expect(history[1]).toMatchObject({ total: 130.5, paid: 100 });
    expect(history[1].months.map((m) => m.month)).toEqual([2, 10]);
  });

  it('lists the lines of the month by date, sessions and internship work together', () => {
    const rows = workRows({
      sessions: [
        {
          sessionId: 's1',
          date: '2020-11-03',
          startTime: '08:45:00',
          endTime: '10:15:00',
          subject: 'Algorithmique',
          classCode: 'ING-1-A',
          presence: 'PRESENT',
          countedMinutes: 90,
          amount: null,
          payNote: 'Inclus dans votre charge (12 h / 294 h)',
          evening: false,
        },
      ],
      invigilations: [],
      supervisions: [],
      defenses: [
        {
          defenseId: 'd1',
          title: 'Covoiturage',
          date: '2020-11-02',
          startTime: '14:00:00',
          role: 'MEMBER',
          amount: 25,
        },
      ],
    } as unknown as Statement);
    expect(rows.map((r) => r.key)).toEqual(['DEFENSE:d1', 'TEACHING:s1']);
    expect(rows[1]).toMatchObject({ presence: 'Présent', duration: '1 h 30', amount: 0 });
    expect(rows[1].note).toContain('Inclus dans votre charge');
    expect(rows[0].title).toBe('Jury PFE · Membre du jury');
  });

  it('groups the lines by week with their total', () => {
    const weeks = weeksOf([row('a', '2026-11-02', 45), row('b', '2026-11-06', 45), row('c', '2026-11-09', 20)]);
    expect(weeks.map((w) => w.label)).toEqual(['Semaine du 2 au 8 nov.', 'Semaine du 9 au 15 nov.']);
    expect(weeks[0].total).toBe(90);
    expect(weeksOf([row('d', '2026-10-02', 0)])[0].label).toBe('Semaine du 28 sept. au 4 oct.');
  });

  it('sends flagged sessions as lines, the rest of the problems in the comment', () => {
    const rows = [row('TEACHING:s1', '2026-11-03', 45), row('DEFENSE:d1', '2026-11-26', 25, 'stage')];
    const request = claimRequest(
      {
        'TEACHING:s1': { reason: 'Durée fausse', comment: ' 2 h, pas 1 h 30 ' },
        'DEFENSE:d1': { reason: null, comment: 'J’étais président' },
      },
      [{ reason: 'Jury PFE manquant', comment: 'Jury du 27 nov.' }],
      'Merci',
      rows,
    );
    expect(request.lines).toEqual([{ kind: 'TEACHING', sourceId: 's1', comment: '[Durée fausse] 2 h, pas 1 h 30' }]);
    expect(request.comment).toBe(
      'Algorithmique (2026-11-26) : J’étais président\n[Jury PFE manquant] Jury du 27 nov.\nMerci',
    );
    expect(claimRequest({}, [], ' ', rows).comment).toBeNull();
    expect(flagText({ reason: null, comment: 'x' })).toBe('x');
  });

  it('tells the teacher what to do with the month and where it stands', () => {
    expect(statusHelp('OPEN')).toContain('validez');
    expect(statusHelp('APPROVED')).toContain('payé');
    expect(statusHelp('OPEN', false)).toContain('pas encore commencé');
    expect(stepOf('OPEN')).toBe(0);
    expect(stepOf('TEACHER_APPROVED')).toBe(1);
    expect(stepOf('APPROVED')).toBe(2);
  });
});
