import { FeeSheet, Statement, StatementSummary } from '@edu/core';
import { contractOf, groupsOf, monthState, payRule, sheetToCheck } from './fees.model';

function sheet(id: string, academicPeriodId: string, status: FeeSheet['status']): FeeSheet {
  return {
    id,
    teacherId: 't1',
    teacherName: null,
    gradeLabel: null,
    permanent: false,
    academicPeriodId,
    periodFrom: '2026-09-01',
    periodTo: '2027-02-28',
    totalHours: 0,
    totalAmount: 0,
    status,
    confirmedAt: null,
    claimedAt: null,
    paidAt: null,
    lines: [],
  };
}

function session(id: string, evening: boolean, amount: number | null, payNote: string | null) {
  return {
    sessionId: id,
    date: '2020-11-03',
    startTime: evening ? '18:00:00' : '08:45:00',
    endTime: evening ? '19:30:00' : '10:15:00',
    subject: 'Algorithmique',
    classCode: 'ING-1-A',
    presence: 'PRESENT',
    countedMinutes: 90,
    rate: amount ? 45 : null,
    amount,
    payNote,
    evening,
  };
}

describe('my fees', () => {
  it('finds the sheet of the semester waiting for my answer', () => {
    const sheets = [sheet('old', 's1', 'CANCELLED'), sheet('new', 's1', 'PENDING'), sheet('other', 's2', 'PENDING')];
    expect(sheetToCheck(sheets, 's1')?.id).toBe('new');
    expect(sheetToCheck([sheet('done', 's1', 'CONFIRMED')], 's1')).toBeNull();
  });

  it('explains what a permanent teacher and a vacataire are paid for', () => {
    expect(payRule(true, 294)[0]).toContain('294 h');
    expect(payRule(true).join(' ')).toContain('soir');
    expect(payRule(false)[0]).toContain('Chaque heure');
  });

  it('says where each month of the semester stands', () => {
    const month = (s: Partial<StatementSummary>) => ({ status: 'OPEN', payment: null, ...s }) as StatementSummary;
    expect(monthState(undefined, true)).toEqual({ label: 'À venir', tone: 'muted' });
    expect(monthState(undefined, false).label).toBe('Aucune séance');
    expect(monthState(month({}), false)).toEqual({ label: 'À valider', tone: 'warn' });
    expect(monthState(month({ status: 'TEACHER_APPROVED' }), false).label).toBe('Chez la direction');
    expect(monthState(month({ status: 'APPROVED', payment: 'IN_SHEET' }), false).label).toBe('Dans la fiche');
    expect(
      monthState(month({ status: 'APPROVED', payment: 'PAID', paidAt: '2027-03-12T10:00:00Z' }), false).label,
    ).toBe('Payé le 12 mars');
  });

  it('groups the month by kind, the hours included in the charge shown as such', () => {
    const groups = groupsOf({
      permanent: true,
      chargeHours: 294,
      chargeDone: 121.5,
      sessions: [
        session('d1', false, null, 'Inclus dans votre charge (121 h 30 / 294 h)'),
        session('e1', true, 52.5, null),
      ],
      invigilations: [],
      supervisions: [],
      defenses: [],
    } as unknown as Statement);
    // Every kind shows, the empty ones too.
    expect(groups.map((g) => g.id)).toEqual(['day', 'evening', 'invigilation', 'supervision', 'jury']);
    expect(groups[2]).toMatchObject({ amount: 0, lines: [], quantity: '0 h' });
    expect(groups[3].quantity).toBe('0 étudiant');
    expect(groups[4].empty).toContain('Aucun jury');
    expect(groups[0]).toMatchObject({ amount: 0, quantity: '1 h 30' });
    expect(groups[0].rate).toContain('Inclus dans votre charge');
    expect(groups[0].lines[0].note).toContain('Inclus');
    expect(groups[1]).toMatchObject({ amount: 52.5, rate: '45,000 TND / h' });
    // Permanent from the start: no label.
    expect(groups[0].lines[0].contract).toBeUndefined();
  });

  it('labels only a vacataire turned permanent: vacataire before his contract Monday, permanent from it', () => {
    const turned = { permanent: true, permanentSince: '2026-10-19' };
    expect(contractOf(turned, '2026-10-16')).toBe('Vacataire');
    expect(contractOf(turned, '2026-10-19')).toBe('Permanent');
    expect(contractOf({ permanent: true, permanentSince: null }, '2020-01-01')).toBeUndefined();
    expect(contractOf({ permanent: false, permanentSince: null }, '2026-10-19')).toBeUndefined();
  });
});
