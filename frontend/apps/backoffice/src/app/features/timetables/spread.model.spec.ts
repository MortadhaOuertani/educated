import { Slot, weeksOf } from './timetables.model';
import { autoRhythm, droppedTimes, spreadDraft, weeksFor } from './spread.model';

describe('spreading a timetable', () => {
  const parts = [
    { code: 'P1', firstWeek: 1, lastWeek: 7, startDate: '2026-09-07' },
    { code: 'P2', firstWeek: 8, lastWeek: 14, startDate: '2026-10-26' },
  ];
  const semester = weeksOf(parts, '2026-09-07', '2027-01-31');
  const p1 = semester.filter((w) => w.part === 'P1');

  it('works out the rhythm from the hours: 42 h, 31 h 30 and 21 h at 3 h a week', () => {
    expect(autoRhythm(42, 3)).toBe('WEEKLY');
    expect(autoRhythm(31.5, 3)).toBe('WEEKLY_THEN_FORTNIGHTLY');
    expect(autoRhythm(21, 3)).toBe('FORTNIGHTLY');
    expect(autoRhythm(null, 3)).toBe('WEEKLY');
  });

  it('gives each rhythm its weeks, A on odd weeks and B on even ones', () => {
    expect(weeksFor('WEEKLY', p1, null)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(weeksFor('FORTNIGHTLY', semester, 'A')).toEqual([1, 3, 5, 7, 9, 11, 13]);
    expect(weeksFor('FORTNIGHTLY', semester, 'B')).toEqual([2, 4, 6, 8, 10, 12, 14]);
    expect(weeksFor('WEEKLY_THEN_FORTNIGHTLY', semester, 'A')).toEqual([1, 2, 3, 4, 5, 6, 7, 9, 11, 13]);
  });

  it('spreads a draft, two fortnightly subjects at the same time taking weeks A and B', () => {
    const slot = (id: string, assignment: string, day: string, start: string, end: string): Slot => ({
      id,
      teachingAssignmentId: assignment,
      roomId: null,
      dayOfWeek: day,
      startTime: start,
      endTime: end,
      subjectName: assignment,
      teacherName: null,
      roomCode: null,
      weekPattern: 'EVERY_WEEK',
      weeks: [],
    });
    const slots = [
      slot('s1', 'maths', 'MONDAY', '08:30', '10:00'),
      slot('s2', 'maths', 'THURSDAY', '08:30', '10:00'),
      slot('s3', 'english', 'TUESDAY', '10:15', '11:45'),
      slot('s4', 'french', 'TUESDAY', '10:15', '11:45'),
    ];
    const lines = spreadDraft(slots, [], { maths: 42, english: 10.5, french: 10.5 }, semester);
    const line = (id: string) => lines.find((l) => l.assignmentId === id);
    expect(line('maths')).toMatchObject({ weeklyHours: 3, rhythm: 'WEEKLY', parity: null, totalHours: 42 });
    expect(line('english')).toMatchObject({ rhythm: 'FORTNIGHTLY', parity: 'A', weeks: [1, 3, 5, 7, 9, 11, 13] });
    expect(line('french')).toMatchObject({ rhythm: 'FORTNIGHTLY', parity: 'B', weeks: [2, 4, 6, 8, 10, 12, 14] });
    // A rhythm chosen in the window wins; P1 alone keeps only its 7 weeks.
    const chosen = spreadDraft(slots, [], { maths: 42 }, p1, { maths: 'FORTNIGHTLY' });
    expect(chosen.find((l) => l.assignmentId === 'maths')).toMatchObject({ weeks: [1, 3, 5, 7], totalHours: 12 });
  });

  it('puts a dropped session on the standard time slot it falls in, else 1 h 30', () => {
    const slots = [
      { startTime: '08:30:00', endTime: '10:00:00' },
      { startTime: '10:15:00', endTime: '11:45:00' },
    ];
    expect(droppedTimes('09:15', slots)).toEqual({ startTime: '08:30', endTime: '10:00' });
    expect(droppedTimes('10:00', slots)).toEqual({ startTime: '10:00', endTime: '11:30' });
  });
});
