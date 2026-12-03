import { initialsOf, pageWindow, plural } from './ax-list';

describe('ax-list', () => {
  it('shows every page when there are few', () => {
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps the first, the last and the neighbours, with gaps', () => {
    expect(pageWindow(10, 20)).toEqual([1, 0, 9, 10, 11, 0, 20]);
    expect(pageWindow(1, 20)).toEqual([1, 2, 0, 20]);
  });

  it('writes counts and initials in French', () => {
    expect(plural(1, 'étudiant')).toBe('1 étudiant');
    expect(plural(3, 'étudiant')).toBe('3 étudiants');
    expect(initialsOf('Sana', 'Trabelsi')).toBe('ST');
    expect(initialsOf(null, null)).toBe('?');
  });
});
