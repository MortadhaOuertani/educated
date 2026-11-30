import {
  minutesText,
  monthKey,
  monthStarted,
  monthsBetween,
  paidPeriod,
  paymentOf,
  semesterMonths,
  semesterName,
  shiftMonth,
} from './teacher-statements';

describe('teacher statements', () => {
  it('writes a month as a key and moves across years', () => {
    expect(monthKey(2026, 9)).toBe('2026-09');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  });

  it('lists the months of an academic year', () => {
    expect(monthsBetween('2026-09-01', '2027-01-31')).toEqual(['2026-09', '2026-10', '2026-11', '2026-12', '2027-01']);
  });

  it('shows minutes as hours', () => {
    expect(minutesText(90)).toBe('1 h 30');
    expect(minutesText(120)).toBe('2 h');
    expect(minutesText(null)).toBe('—');
  });

  it('pays by semester: September to February, then March to August', () => {
    expect(semesterMonths('2026-11')).toEqual(['2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02']);
    expect(semesterMonths('2027-02')[0]).toBe('2026-09');
    expect(semesterMonths('2027-03')).toEqual(['2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08']);
    expect(semesterMonths('2027-08')[0]).toBe('2027-03');
    expect(semesterName('2027-01')).toBe('Semestre 1 · 2026-2027');
    expect(semesterName('2027-06')).toBe('Semestre 2 · 2026-2027');
  });

  it('pays an academic semester with the months of the semester it ends in', () => {
    expect(paidPeriod({ startDate: '2026-09-01', endDate: '2027-01-31' })).toEqual({
      startDate: '2026-09-01',
      endDate: '2027-02-28',
    });
    expect(paidPeriod({ startDate: '2027-02-01', endDate: '2027-07-31' })).toEqual({
      startDate: '2027-03-01',
      endDate: '2027-08-31',
    });
  });

  it('says where a month stands for payment', () => {
    expect(paymentOf({ status: 'APPROVED', payment: 'PAID', paidAt: '2027-02-12T10:00:00Z' }).label).toBe(
      'Payé le 12/02/2027',
    );
    expect(paymentOf({ status: 'APPROVED', payment: 'IN_SHEET', paidAt: null }).label).toBe('À payer');
    expect(paymentOf({ status: 'APPROVED', payment: null, paidAt: null }).label).toBe('Payé en fin de semestre');
    expect(paymentOf({ status: 'OPEN', payment: null, paidAt: null }).label).toBe('Pas encore approuvé');
  });

  it('knows whether a month has started', () => {
    const today = new Date(2026, 10, 30);
    expect(monthStarted('2026-10', today)).toBe(true);
    expect(monthStarted('2026-11', today)).toBe(true);
    expect(monthStarted('2026-12', today)).toBe(false);
  });
});
