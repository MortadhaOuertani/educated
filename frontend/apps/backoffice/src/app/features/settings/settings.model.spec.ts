import { nextYear, nextYearCode } from './settings.model';

describe('preparing the next academic year', () => {
  it('moves dates and codes a year later', () => {
    expect(nextYear('2026-09-01')).toBe('2027-09-01');
    expect(nextYear('2028-02-29')).toBe('2029-02-28');
    expect(nextYear('')).toBe('');
    expect(nextYearCode('2026-2027')).toBe('2027-2028');
    expect(nextYearCode('Été')).toBe('Été (copie)');
  });
});
