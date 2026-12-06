import { absenceRate, attendanceTotals, calendarBar, comingEvents, lateInstallments, nextExam, upcomingSessions, mentionOf } from './home.model';

describe('student home', () => {
  it('adds up the attendance of all subjects and keeps the worst level', () => {
    const totals = attendanceTotals([
      { teachingAssignmentId: 'a', sessions: 12, unjustifiedAbsences: 1, level: 'OK' },
      { teachingAssignmentId: 'b', sessions: 11, unjustifiedAbsences: 3, level: 'CRITICAL' },
      { teachingAssignmentId: 'c', sessions: 12, unjustifiedAbsences: 2, level: 'AT_RISK' },
    ]);
    expect(totals).toEqual({ sessions: 35, absences: 6, worst: 'CRITICAL' });
  });

  it('finds the next exam and the coming sessions in time order', () => {
    const exam = (id: string, examDate: string) => ({
      id,
      subjectName: id,
      examDate,
      startTime: '09:00:00',
      roomCodes: [],
    });
    expect(
      nextExam([exam('late', '2027-01-20'), exam('past', '2026-10-01'), exam('soon', '2027-01-11')], '2026-11-21')?.id,
    ).toBe('soon');

    const session = (id: string, date: string, startTime: string) => ({
      id,
      date,
      startTime,
      endTime: '10:00:00',
      status: 'SCHEDULED',
      subjectName: id,
      teacherName: null,
      roomCode: null,
      cancellationReason: null,
    });
    const coming = upcomingSessions(
      [
        session('b', '2026-11-24', '08:30:00'),
        session('old', '2026-11-20', '08:30:00'),
        session('a', '2026-11-23', '10:15:00'),
      ],
      '2026-11-21',
      5,
    );
    expect(coming.map((s) => s.id)).toEqual(['a', 'b']);
  });

  it('counts the late installments', () => {
    const installments = [
      { number: 1, dueDate: '2026-09-15', status: 'PAID' },
      { number: 2, dueDate: '2026-10-15', status: 'OVERDUE' },
    ];
    expect(lateInstallments(installments)).toBe(1);
  });

  it('gives the French mention of a score, whatever the scale', () => {
    expect(mentionOf(17, 20).label).toBe('Très bien');
    expect(mentionOf(14, 20).label).toBe('Bien');
    expect(mentionOf(6, 10).label).toBe('Assez bien');
    expect(mentionOf(10, 20).label).toBe('Passable');
    expect(mentionOf(8, 20)).toEqual({ label: 'Insuffisant', tone: 'tone-red' });
  });
});

describe('home calendar and absences', () => {
  it('places an event on the year line, clipped to the year', () => {
    expect(calendarBar({ startDate: '2026-09-01', endDate: '2026-09-01' }, '2026-09-01', '2026-09-10')).toEqual({
      left: 0,
      width: 10,
    });
    const end = calendarBar({ startDate: '2026-09-06', endDate: '2026-12-31' }, '2026-09-01', '2026-09-10');
    expect(end.left).toBe(50);
    expect(end.width).toBe(50);
  });

  it('keeps the events not over yet, soonest first', () => {
    const e = (label: string, startDate: string, endDate: string) =>
      ({ kind: 'OTHER', label, startDate, endDate }) as const;
    const list = [e('b', '2026-12-20', '2027-01-02'), e('old', '2026-10-01', '2026-10-01'), e('a', '2026-12-10', '2026-12-10')];
    expect(comingEvents(list, '2026-12-05', 5).map((x) => x.label)).toEqual(['a', 'b']);
  });

  it('gives the rate of unjustified absences', () => {
    const s = (sessions: number, unjustifiedAbsences: number, level: 'OK' | 'AT_RISK' | 'CRITICAL') => ({
      teachingAssignmentId: 'x',
      sessions,
      unjustifiedAbsences,
      level,
    });
    expect(absenceRate([s(20, 1, 'OK'), s(10, 2, 'AT_RISK')])).toEqual({ rate: 10, absences: 3, sessions: 30, worst: 'AT_RISK' });
    expect(absenceRate([]).rate).toBe(0);
  });
});
