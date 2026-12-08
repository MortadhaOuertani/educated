import { AppModule, RoleDetail } from '@edu/core';
import { sectionsOf } from '../../core/access';
import {
  ENTITY_GROUPS,
  MODULE_LABELS,
  RELATED_READS,
  entitiesOf,
  isPlainRead,
  layersFormOf,
  moduleOf,
  navigationRulesOf,
  readRule,
  withRight,
} from './roles.model';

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

  it('lets every section of the menu be given its rights: its object is in the editor, under the same module', () => {
    for (const module of Object.keys(MODULE_LABELS) as AppModule[]) {
      for (const section of sectionsOf(module)) {
        expect([section.link, moduleOf(section.entityType)]).toEqual([section.link, module]);
      }
    }
  });

  it('gives each module of the editor at least one section of the menu', () => {
    for (const module of Object.keys(MODULE_LABELS) as AppModule[]) {
      expect([module, sectionsOf(module).length > 0]).toEqual([module, true]);
    }
  });

  it('has the objects of the newer sections', () => {
    for (const code of ['PreRegistrationRequest', 'InternshipCampaign', 'DefenseMention', 'PaymentMode', 'PaymentPeriod', 'TeacherStatement', 'TeachingUnit', 'StudyPlanSubject']) {
      expect([code, moduleOf(code) !== null]).toEqual([code, true]);
    }
  });
});

describe('hiding sections of the menu', () => {
  it('reads the hidden sections from the refused navigation rules and saves them back', () => {
    const detail = {
      role: { description: null },
      visibleModules: ['STAGES'],
      typePermissions: [],
      navigationPermissions: [
        { itemPath: '/mentions', navigate: 'DENY' },
        { itemPath: '/jurys', navigate: 'ALLOW' },
      ],
      deniedActions: [],
    } as unknown as RoleDetail;
    const form = layersFormOf(detail);
    expect(form.hiddenSections).toEqual(['/mentions']);
    expect(navigationRulesOf({ ...form, hiddenSections: ['/mentions', '/sessions-stage'] })).toEqual([
      { itemPath: '/mentions', navigate: 'DENY' },
      { itemPath: '/sessions-stage', navigate: 'DENY' },
    ]);
  });
});
