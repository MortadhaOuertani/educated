import { FeeSheet } from '@edu/core';
import { payRule, sheetToCheck } from './fees.model';

function sheet(id: string, academicPeriodId: string, status: FeeSheet['status']): FeeSheet {
  return {
    id,
    teacherId: 't1',
    teacherName: null,
    gradeLabel: null,
    permanent: false,
    academicPeriodId,
    periodFrom: '2026-09-14',
    periodTo: '2027-01-31',
    totalHours: 0,
    totalAmount: 0,
    status,
    confirmedAt: null,
    claimedAt: null,
    paidAt: null,
    lines: [],
  };
}

describe('my fees', () => {
  it('finds the sheet of the semester waiting for my answer', () => {
    const sheets = [sheet('old', 's1', 'CANCELLED'), sheet('new', 's1', 'PENDING'), sheet('other', 's2', 'PENDING')];
    expect(sheetToCheck(sheets, 's1')?.id).toBe('new');
    expect(sheetToCheck([sheet('done', 's1', 'CONFIRMED')], 's1')).toBeNull();
  });

  it('explains what a permanent teacher and a vacataire are paid for', () => {
    expect(payRule(true)).toContain('soir');
    expect(payRule(false)).toContain('chaque heure');
  });
});
