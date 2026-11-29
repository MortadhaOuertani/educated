import { minutesText, monthKey, monthsBetween, shiftMonth } from './teacher-statements';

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
});
