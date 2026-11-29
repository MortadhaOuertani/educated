import { balanceTone, extraHours, initials } from './overtime.model';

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
});
