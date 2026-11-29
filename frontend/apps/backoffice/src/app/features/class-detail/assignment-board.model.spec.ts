import { Assignment, Plan, boardCards, weeklyLoad, weeksIn } from './assignment-board.model';

describe('assignment board', () => {
  const name = (fr: string) => ({ fr, en: null, ar: null });
  const plans: Plan[] = [
    {
      studyLevelId: 'L1',
      semesterNumber: 1,
      units: [
        {
          subjects: [
            {
              id: 'ps1',
              subjectCode: 'ALG',
              subjectName: name('Algèbre'),
              lectureHours: 42,
              tutorialHours: 21,
              labHours: null,
            },
            {
              id: 'ps2',
              subjectCode: 'ANG',
              subjectName: name('Anglais'),
              lectureHours: null,
              tutorialHours: null,
              labHours: null,
              deferredSemester: 2,
            },
          ],
        },
      ],
    },
    { studyLevelId: 'L2', semesterNumber: 1, units: [{ subjects: [] }] },
  ];
  const periods = [
    {
      id: 'p1',
      code: 'S1',
      name: name('S1'),
      orderIndex: 1,
      startDate: '',
      endDate: '',
      parts: [{ code: 'P1', firstWeek: 1, lastWeek: 14, startDate: '', endDate: '' }],
    },
  ];
  const assignment: Assignment = {
    id: 'a1',
    studyPlanSubjectId: 'ps1',
    subjectCode: 'ALG',
    subjectName: name('Algèbre'),
    sessionType: 'LECTURE',
    plannedHours: 42,
    teacherId: 't1',
    teacherName: 'X',
    semesterNumber: 1,
  };

  it('makes a card per subject and kind of session of the level, with its assignment and weekly hours', () => {
    const cards = boardCards(plans, 'L1', [assignment], periods);
    expect(cards.map((c) => c.key)).toEqual(['ps1:LECTURE', 'ps1:TUTORIAL', 'ps2:LECTURE']);
    expect(cards[0]).toMatchObject({ hours: 42, perWeek: 3, semester: 1, assignment: { id: 'a1' } });
    expect(cards[1]).toMatchObject({ hours: 21, perWeek: 1.5, assignment: null });
    // Deferred to semester 2 (no parts known there: 14 weeks).
    expect(cards[2]).toMatchObject({ semester: 2, deferred: true, hours: 0 });
  });

  it('counts the weeks of a semester and a teacher’s weekly load', () => {
    expect(weeksIn(periods[0])).toBe(14);
    expect(weeksIn(undefined)).toBe(14);
    expect(weeklyLoad([assignment, { ...assignment, id: 'a2', plannedHours: 21 }], 't1', 1, 14)).toBe(4.5);
    expect(weeklyLoad([assignment], 't1', 2, 14)).toBe(0);
  });
});
