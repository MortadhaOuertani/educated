import { FeeSheet } from '@edu/core';
import {
  inSemester,
  monthBounds,
  monthsOf,
  semesterOf,
  weekTotals,
  weeklyByTeacher,
  weeksOfMonth,
} from './teacher-fees.model';

function sheet(teacherId: string, status: FeeSheet['status'], lines: [string, number][]): FeeSheet {
  return {
    id: teacherId + status,
    teacherId,
    teacherName: teacherId === 't1' ? 'Amira Ben Salah' : 'Mehdi Jaziri',
    gradeLabel: null,
    permanent: null,
    academicPeriodId: 's1',
    periodFrom: '2026-09-14',
    periodTo: '2027-01-31',
    totalHours: 0,
    totalAmount: 0,
    status,
    confirmedAt: null,
    claimedAt: null,
    paidAt: null,
    lines: lines.map(([workDate, amount]) => ({
      id: workDate,
      kind: 'TEACHING_EVENING',
      sourceId: workDate,
      workDate,
      quantity: 1,
      rate: amount,
      amount,
      label: null,
      claimComment: null,
    })),
  };
}

const S1 = { id: 's1', startDate: '2026-09-14', endDate: '2027-01-31' };
const S2 = { id: 's2', startDate: '2027-02-08', endDate: '2027-06-30' };

describe('teacher fees', () => {
  it('knows the first and last day of a month', () => {
    expect(monthBounds('2026-11')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(monthBounds('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('lists the months of a semester, across the new year', () => {
    expect(monthsOf(S1)).toEqual(['2026-09', '2026-10', '2026-11', '2026-12', '2027-01']);
  });

  it('opens on the semester running today, else the last one started', () => {
    expect(semesterOf([S1, S2], '2026-11-29')).toBe(S1);
    expect(semesterOf([S1, S2], '2027-02-02')).toBe(S1);
    expect(semesterOf([S1, S2], '2027-03-01')).toBe(S2);
    expect(semesterOf([S1, S2], '2026-01-01')).toBe(S1);
  });

  it('keeps the sheets of the semester', () => {
    expect(inSemester({ academicPeriodId: 's1', periodFrom: '2026-09-14', periodTo: '2027-01-31' }, S1)).toBe(true);
    expect(inSemester({ academicPeriodId: 's2', periodFrom: '2027-02-08', periodTo: '2027-06-30' }, S1)).toBe(false);
    // An older sheet without a semester counts where its dates fall.
    expect(inSemester({ academicPeriodId: null, periodFrom: '2026-10-01', periodTo: '2026-10-31' }, S1)).toBe(true);
  });

  it('cuts a month into weeks from Monday to Sunday', () => {
    // November 2026 starts on a Sunday and ends on a Monday.
    expect(weeksOfMonth('2026-11').map((w) => w.label)).toEqual(['1–1', '2–8', '9–15', '16–22', '23–29', '30–30']);
    expect(weeksOfMonth('2026-11')[1]).toEqual({ from: '2026-11-02', to: '2026-11-08', label: '2–8' });
  });

  it('adds up what each teacher earned in each week, only for the chosen states', () => {
    const weeks = weeksOfMonth('2026-11');
    const sheets = [
      sheet('t1', 'PAID', [
        ['2026-11-03', 60],
        ['2026-11-05', 60],
        ['2026-11-30', 30],
      ]),
      sheet('t2', 'CONFIRMED', [['2026-11-10', 100]]),
      sheet('t2', 'CANCELLED', [['2026-11-10', 999]]),
    ];
    const paid = weeklyByTeacher(sheets, weeks, ['PAID']);
    expect(paid).toEqual([
      { teacherId: 't1', teacherName: 'Amira Ben Salah', weeks: [0, 120, 0, 0, 0, 30], total: 150 },
    ]);
    const all = weeklyByTeacher(sheets, weeks, ['PAID', 'CONFIRMED']);
    expect(all.map((r) => r.teacherId)).toEqual(['t1', 't2']);
    expect(weekTotals(all, weeks.length)).toEqual([0, 120, 100, 0, 0, 30]);
  });
});
