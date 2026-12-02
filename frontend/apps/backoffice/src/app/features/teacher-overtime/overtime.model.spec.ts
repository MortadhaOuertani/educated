import { balanceTone, extraHours, initials, semesterState, signedHours, situationOf, yearExtra } from './overtime.model';

const balance = (done: number, due: number) => ({ done, due, extra: done - due, rate: 35, amount: 0 });

describe('heures supplémentaires', () => {
  it('adds up the extra hours of the year, shortfalls included', () => {
    const semesters = [
      { periodId: 's1', name: 'S1', startDate: '', endDate: '', day: balance(277.5, 252), evening: balance(0, 0) },
      { periodId: 's2', name: 'S2', startDate: '', endDate: '', day: balance(92.25, 252), evening: balance(8.5, 0) },
    ];
    expect(extraHours({ semesters })).toBe(-125.75);
  });

  it('tells extra hours from a shortfall', () => {
    expect(balanceTone({ extra: 25.5 })).toBe('over');
    expect(balanceTone({ extra: -159.75 })).toBe('short');
    expect(balanceTone({ extra: 0 })).toBe('even');
  });

  it('takes two letters for the avatar', () => {
    expect(initials('AGREBI Ines')).toBe('AI');
  });

  it('counts no shortfall in a running semester, and one in a finished semester', () => {
    const today = '2026-12-02';
    const s1 = { periodId: 's1', name: 'S1', startDate: '2026-09-14', endDate: '2027-01-30', day: balance(60, 192), evening: balance(6, 0) };
    const s2 = { periodId: 's2', name: 'S2', startDate: '2027-02-15', endDate: '2027-06-30', day: balance(0, 192), evening: balance(0, 0) };
    expect(semesterState(s1, today)).toBe('running');
    expect(semesterState(s2, today)).toBe('future');
    const running = { semesters: [s1, s2], supervision: balance(2, 12) };
    expect(yearExtra(running, today)).toBe(6);
    expect(situationOf(running, today)).toBe('over');
    const finished = { periodId: 's0', name: 'S0', startDate: '2026-02-01', endDate: '2026-06-30', day: balance(150, 192), evening: balance(0, 0) };
    expect(situationOf({ semesters: [finished], supervision: balance(12, 12) }, today)).toBe('short');
    expect(signedHours(-42)).toBe('−42 h');
    expect(signedHours(12.5)).toBe('+12,5 h');
  });
});
