import { attendanceTotals, lateInstallments, nextExam, upcomingSessions, mentionOf } from './home.model';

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
