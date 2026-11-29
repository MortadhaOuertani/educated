import { RELATED_READS, entitiesOf, isPlainRead, moduleOf, readRule, withRight, ENTITY_GROUPS } from './roles.model';

describe('role editor helpers', () => {
  it('finds the objects of a module, attendance counting as Scolarité', () => {
    expect(entitiesOf('FINANCES')).toContain('Installment');
    expect(entitiesOf('SCOLARITE')).toContain('StudentAbsenceRequest');
    expect(moduleOf('Payment')).toBe('FINANCES');
    expect(moduleOf('Unknown')).toBeNull();
  });

  it('gives Finances the reads its screens need in other modules', () => {
    expect(RELATED_READS.FINANCES).toContain('Student');
  });

  it('makes a read-only right, and recognises one', () => {
    const rule = readRule('Installment');
    expect(rule.read).toBe('ALLOW');
    expect(isPlainRead(rule)).toBe(true);
    expect(isPlainRead({ ...rule, write: 'ALLOW' })).toBe(false);
  });
});

describe('changing one right of a role', () => {
  it('adds a rule, keeps its other rights, and drops it once everything is inherited', () => {
    const read = withRight([], 'Room', 'read', 'ALLOW');
    expect(read).toEqual([
      { targetType: 'Room', read: 'ALLOW', write: 'INHERIT', create: 'INHERIT', delete: 'INHERIT', navigate: 'ALLOW' },
    ]);
    const both = withRight(read, 'Room', 'delete', 'DENY');
    expect([both[0].read, both[0].delete]).toEqual(['ALLOW', 'DENY']);
    expect(withRight(withRight(both, 'Room', 'delete', 'INHERIT'), 'Room', 'read', 'INHERIT')).toEqual([]);
  });

  it('knows every object once', () => {
    const codes = ENTITY_GROUPS.flatMap((g) => g.entities.map((e) => e.code));
    expect(new Set(codes).size).toBe(codes.length);
  });
});
