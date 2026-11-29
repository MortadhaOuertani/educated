import { rangeOf } from './period';

describe('rangeOf', () => {
  const today = new Date(2026, 10, 25); // Wednesday 25 November 2026

  it('gives this week and next week from Monday to Sunday', () => {
    expect(rangeOf('week', today)).toEqual({ from: '2026-11-23', to: '2026-11-29' });
    expect(rangeOf('nextWeek', today)).toEqual({ from: '2026-11-30', to: '2026-12-06' });
  });

  it('gives the last 30 days and the semester of today', () => {
    expect(rangeOf('month', today)).toEqual({ from: '2026-10-27', to: '2026-11-25' });
    const periods = [
      {
        id: '1',
        code: 'S1',
        name: { fr: 'S1', en: null, ar: null },
        orderIndex: 1,
        startDate: '2026-09-01',
        endDate: '2027-01-31',
      },
      {
        id: '2',
        code: 'S2',
        name: { fr: 'S2', en: null, ar: null },
        orderIndex: 2,
        startDate: '2027-02-01',
        endDate: '2027-06-30',
      },
    ];
    expect(rangeOf('semester', today, periods)).toEqual({ from: '2026-09-01', to: '2027-01-31' });
    expect(rangeOf('custom', today)).toBeNull();
  });
});
