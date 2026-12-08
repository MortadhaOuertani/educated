import { Me } from './models';
import { portalsOf } from './portals';

const base: Me = {
  userId: 'u1',
  username: 'someone',
  email: null,
  firstName: null,
  lastName: null,
  personType: null,
  personId: null,
  administrative: false,
  theme: 'SYSTEM',
  displayDensity: 'NORMAL',
  preferredLocale: 'fr',
  establishmentId: null,
  visibleModules: [],
  permissions: {},
  deniedActions: [],
  hiddenSections: [],
};

describe('portalsOf', () => {
  it('gives each kind of person their portal', () => {
    expect(portalsOf({ ...base, personType: 'STUDENT' })).toEqual(['STUDENT']);
    expect(portalsOf({ ...base, personType: 'TEACHER' })).toEqual(['TEACHER']);
    expect(portalsOf({ ...base, personType: 'STAFF', permissions: { Student: ['READ'] } })).toEqual(['BACK_OFFICE']);
    expect(portalsOf({ ...base, administrative: true })).toEqual(['BACK_OFFICE']);
  });

  it('lets a teacher with a back-office role use both portals, teacher first', () => {
    expect(portalsOf({ ...base, personType: 'TEACHER', permissions: { Student: ['READ'] } })).toEqual([
      'TEACHER',
      'BACK_OFFICE',
    ]);
  });

  it('gives no portal to an account without a person or a role', () => {
    expect(portalsOf(base)).toEqual([]);
  });
});
