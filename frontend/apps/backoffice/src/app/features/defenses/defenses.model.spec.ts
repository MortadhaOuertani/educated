import { Mention, presidentOf, suggestMention } from './defenses.model';

const mentions: Mention[] = [
  { id: 'b', label: 'Bien', minGrade: 14 },
  { id: 'e', label: 'Excellent', minGrade: 18 },
  { id: 'ab', label: 'Assez bien', minGrade: 12 },
  { id: 'f', label: 'Félicitations', minGrade: null },
];

describe('suggestMention', () => {
  it('takes the highest mention the grade reaches', () => {
    expect(suggestMention(15.5, mentions)?.label).toBe('Bien');
    expect(suggestMention(18, mentions)?.label).toBe('Excellent');
  });

  it('suggests none below every minimum or without a grade', () => {
    expect(suggestMention(11, mentions)).toBeNull();
    expect(suggestMention(null, mentions)).toBeNull();
  });
});

describe('presidentOf', () => {
  it('names the member who presides', () => {
    const members = [
      { teacherId: '1', name: 'A', role: 'MEMBER' },
      { teacherId: '2', name: 'B', role: 'PRESIDENT' },
    ];
    expect(presidentOf({ members })).toBe('B');
    expect(presidentOf({ members: [] })).toBeNull();
  });
});
