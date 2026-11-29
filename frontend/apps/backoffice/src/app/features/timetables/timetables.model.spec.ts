import {
  hoursText,
  monthsOf,
  plannedWeeks,
  publishedWeeks,
  Session,
  Timetable,
  weeksOf,
  weekNumberOf,
  dayOfWeek,
  daysOf,
  draftEvents,
  filterSessions,
  matches,
  toEvent,
} from './timetables.model';

const session = (over: Partial<Session>): Session => ({
  id: 's',
  teacherId: 't',
  schoolClassId: 'c1',
  subjectCode: 'NET',
  roomId: 'r1',
  classCode: 'ING-4-A',
  date: '2026-11-23',
  startTime: '08:45:00',
  endTime: '10:15:00',
  subjectName: 'Réseaux',
  teacherName: 'JAZIRI Mehdi',
  roomCode: 'B-215',
  status: 'SCHEDULED',
  makeUp: false,
  cancellationReason: null,
  ...over,
});

describe('timetables model', () => {
  const list = [
    session({ id: 'a' }),
    session({ id: 'b', date: '2026-11-25', status: 'CANCELLED' }),
    session({ id: 'c', date: '2026-11-27', makeUp: true }),
    session({ id: 'd', status: 'TEACHER_ABSENT' }),
  ];
  const ids = (l: Session[]) => l.map((s) => s.id);

  it('keeps every session without filters', () => {
    expect(ids(filterSessions(list, { from: '', to: '', states: [] }))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('filters by dates, both included', () => {
    expect(ids(filterSessions(list, { from: '2026-11-25', to: '2026-11-27', states: [] }))).toEqual(['b', 'c']);
  });

  it('filters by states, a make-up counting as MAKE_UP', () => {
    expect(ids(filterSessions(list, { from: '', to: '', states: ['MAKE_UP', 'TEACHER_ABSENT'] }))).toEqual(['c', 'd']);
    expect(ids(filterSessions(list, { from: '', to: '', states: ['SCHEDULED'] }))).toEqual(['a', 'c']);
  });

  it('shows the subject, then the room and the other side', () => {
    expect(toEvent(list[0], 'class').title).toBe('Réseaux\nSalle B-215 · JAZIRI Mehdi');
    expect(toEvent(session({ roomCode: null }), 'teacher').title).toBe('Réseaux\nSalle à définir · ING-4-A');
    expect(list.map((s) => toEvent(s, 'class').tone)).toEqual(['blue', 'cancelled', 'violet', 'red']);
  });

  it('lists the days of a closure, both ends included, across months', () => {
    expect(daysOf('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(daysOf('2026-11-25', '2026-11-25')).toEqual(['2026-11-25']);
  });

  it('reads the day of the week of a date', () => {
    expect(dayOfWeek('2026-11-23')).toBe('MONDAY');
    expect(dayOfWeek('2026-11-29')).toBe('SUNDAY');
  });

  it('matches the filter criteria, the level through the class', () => {
    const none = { levelId: '', classId: '', teacherId: '', subjectCode: '', roomId: '' };
    expect(matches(list[0], none, {})).toBe(true);
    expect(matches(list[0], { ...none, levelId: 'L1' }, { c1: 'L1' })).toBe(true);
    expect(matches(list[0], { ...none, levelId: 'L2' }, { c1: 'L1' })).toBe(false);
    expect(matches(list[0], { ...none, roomId: 'r2' }, {})).toBe(false);
  });

  it('shows the draft slots on their days, inside the calendar and the week rhythm', () => {
    const draft: Timetable = {
      id: 't1',
      name: 'Emploi',
      status: 'DRAFT',
      versionNumber: 2,
      schoolClassId: 'c1',
      academicPeriodId: 'p1',
      validFrom: '2026-11-24',
      validTo: '2026-12-31',
      slots: [
        {
          id: 's1',
          teachingAssignmentId: 'a',
          roomId: null,
          dayOfWeek: 'MONDAY',
          startTime: '09:00',
          endTime: '10:30',
          subjectName: 'Réseaux',
          teacherName: 'X',
          roomCode: null,
          weekPattern: 'EVERY_WEEK',
          weeks: [],
        },
        {
          id: 's2',
          teachingAssignmentId: 'a',
          roomId: null,
          dayOfWeek: 'TUESDAY',
          startTime: '09:00',
          endTime: '10:30',
          subjectName: 'Réseaux',
          teacherName: 'X',
          roomCode: null,
          weekPattern: 'ODD_WEEKS',
          weeks: [],
        },
      ],
    };
    // 23 Nov is before the calendar; 24 Nov is in ISO week 48 (even), 1 Dec in week 49 (odd).
    const days = ['2026-11-23', '2026-11-24', '2026-11-30', '2026-12-01'];
    expect(draftEvents(draft, days).map((e) => e.id)).toEqual(['slot:s1:2026-11-30', 'slot:s2:2026-12-01']);
    expect(draftEvents(draft, days)[0]).toMatchObject({ draft: true, tone: 'amber', startTime: '09:00' });
    // A slot limited to some weeks is drawn only on those weeks.
    const limited = { ...draft, slots: [{ ...draft.slots[0], weeks: [12] }] };
    const weekOf = (day: string) => (day < '2026-11-30' ? 12 : 13);
    expect(draftEvents(limited, days, weekOf).map((e) => e.id)).toEqual([]);
    expect(draftEvents(limited, ['2026-11-23', '2026-11-24'], () => 12)).toEqual([]);
    expect(draftEvents({ ...limited, validFrom: '2026-11-01' }, ['2026-11-23'], weekOf).map((e) => e.id)).toEqual([
      'slot:s1:2026-11-23',
    ]);
  });

  it('numbers the weeks of each part with their dates and marks those outside the calendar', () => {
    const parts = [
      { code: 'P1', firstWeek: 1, lastWeek: 2, startDate: '2026-08-31' },
      { code: 'P2', firstWeek: 3, lastWeek: 3, startDate: '2026-09-14' },
    ];
    expect(weeksOf(parts, '2026-09-07', '2026-12-31')).toEqual([
      { number: 1, part: 'P1', start: '2026-08-31', end: '2026-09-06', inCalendar: false },
      { number: 2, part: 'P1', start: '2026-09-07', end: '2026-09-13', inCalendar: true },
      { number: 3, part: 'P2', start: '2026-09-14', end: '2026-09-20', inCalendar: true },
    ]);
  });

  it('finds the semester week of a day', () => {
    const weeks = weeksOf(
      [
        { code: 'P1', firstWeek: 1, lastWeek: 2, startDate: '2026-08-31' },
        { code: 'P2', firstWeek: 3, lastWeek: 4, startDate: '2026-09-14' },
      ],
      '2026-09-07',
      '2026-12-31',
    );
    expect(weekNumberOf(weeks, '2026-09-16')).toBe(3);
    expect(weekNumberOf(weeks, '2027-01-10')).toBeNull();
  });

  it('finds the weeks a timetable plans and the weeks already published', () => {
    const parts = [{ code: 'P1', firstWeek: 1, lastWeek: 4, startDate: '2026-09-07' }];
    const weeks = weeksOf(parts, '2026-09-07', '2026-10-04');
    const slot = (over: Partial<Timetable['slots'][0]>) => ({
      id: 's',
      teachingAssignmentId: 'a',
      roomId: null,
      dayOfWeek: 'MONDAY',
      startTime: '09:00',
      endTime: '10:30',
      subjectName: 'X',
      teacherName: null,
      roomCode: null,
      weekPattern: 'EVERY_WEEK',
      weeks: [] as number[],
      ...over,
    });
    const t = (slots: Timetable['slots']): Timetable => ({
      id: 't',
      name: 'E',
      status: 'DRAFT',
      versionNumber: 1,
      schoolClassId: 'c',
      academicPeriodId: 'p',
      validFrom: '2026-09-07',
      validTo: '2026-10-04',
      slots,
    });
    expect([...plannedWeeks(t([slot({ weeks: [2, 3] })]), weeks)]).toEqual([2, 3]);
    expect([...plannedWeeks(t([slot({})]), weeks)]).toEqual([1, 2, 3, 4]);
    // 7 Sep 2026 is in ISO week 37 (odd): weeks 1 and 3 of the semester.
    expect([...plannedWeeks(t([slot({ weekPattern: 'ODD_WEEKS' })]), weeks)]).toEqual([1, 3]);
    expect([...publishedWeeks(['2026-09-08', '2026-09-09', '2026-09-22', '2027-01-01'], weeks)]).toEqual([1, 3]);
  });

  it('spans each month over its weeks and writes hours', () => {
    const weeks = weeksOf(
      [{ code: 'P1', firstWeek: 1, lastWeek: 6, startDate: '2026-09-07' }],
      '2026-09-07',
      '2026-12-31',
    );
    expect(monthsOf(weeks)).toEqual([
      // The week of 28 September has its Thursday on 1 October.
      { label: 'Sept.', span: 3 },
      { label: 'Oct.', span: 3 },
    ]);
    expect(hoursText(19.5)).toBe('19h30');
    expect(hoursText(42)).toBe('42h00');
  });
});
