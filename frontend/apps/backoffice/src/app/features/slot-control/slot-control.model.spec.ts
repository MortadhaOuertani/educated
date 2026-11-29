import { Conflict, groupConflicts, overlapText, perWeekday } from './slot-control.model';

const session = (start: string, end: string) => ({
  id: start,
  date: '2026-11-23',
  startTime: start,
  endTime: end,
  subjectName: 'Réseaux',
  teacherName: 'X',
  classCode: 'ING-3',
  roomCode: 'B-102',
});
const conflict = (resourceId: string, date: string, a: [string, string], b: [string, string]): Conflict => ({
  kind: 'ROOM',
  resourceId,
  resourceLabel: resourceId,
  date,
  overlapMinutes: 30,
  first: session(...a),
  second: session(...b),
});

describe('slot control', () => {
  it('groups by room, the most loaded first, and says how they overlap', () => {
    const list = [
      conflict('B-217', '2026-11-23', ['08:45', '10:15'], ['09:30', '11:00']),
      conflict('B-102', '2026-11-23', ['08:45', '10:15'], ['08:45', '10:15']),
      conflict('B-102', '2026-11-24', ['10:30', '12:00'], ['10:30', '12:00']),
    ];
    expect(groupConflicts(list).map((g) => [g.label, g.conflicts.length])).toEqual([
      ['B-102', 2],
      ['B-217', 1],
    ]);
    expect(overlapText(list[0])).toBe('se chevauchent 30 min');
    expect(overlapText(list[1])).toBe('2 séances en même temps');
    expect(perWeekday(list).slice(0, 2)).toEqual([
      { day: 'Lun', count: 2 },
      { day: 'Mar', count: 1 },
    ]);
  });
});
