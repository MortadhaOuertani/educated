import { FeeLine, feeTotal, feeUnit, linesByKind } from './teacher-fees';

function line(kind: FeeLine['kind'], quantity: number, amount: number): FeeLine {
  return {
    id: null,
    kind,
    sourceId: kind + amount,
    workDate: '2026-11-03',
    quantity,
    rate: null,
    amount,
    label: null,
    claimComment: null,
  };
}

describe('teacher fee lines', () => {
  it('groups lines by kind of work, teaching first', () => {
    const lines = [line('SUPERVISION', 1, 350), line('TEACHING_EVENING', 1.5, 82.5), line('TEACHING_EVENING', 3, 165)];
    expect(linesByKind(lines).map((g) => [g.kind, g.quantity, g.amount])).toEqual([
      ['TEACHING_EVENING', 4.5, 247.5],
      ['SUPERVISION', 1, 350],
    ]);
  });

  it('adds amounts to the millime', () => {
    expect(feeTotal([line('JURY', 1, 0.1), line('JURY', 1, 0.2)])).toBe(0.3);
  });
});

describe('fee units', () => {
  it('puts students and defenses in the plural', () => {
    expect(feeUnit('SUPERVISION', 3)).toBe('étudiants');
    expect(feeUnit('JURY', 1)).toBe('soutenance');
    expect(feeUnit('TEACHING_DAY', 4.5)).toBe('h');
  });
});
