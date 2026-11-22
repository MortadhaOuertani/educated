import { toFullCalendarEvent } from './calendar.model';

describe('calendar events', () => {
  it('gives FullCalendar the start and end, the colour token and the tone as a class', () => {
    const event = toFullCalendarEvent({
      id: 's1',
      title: 'Réseaux',
      date: '2026-11-23',
      startTime: '08:30:00',
      endTime: '10:00:00',
      tone: 'green',
    });
    expect(event).toEqual({
      id: 's1',
      title: 'Réseaux',
      start: '2026-11-23T08:30:00',
      end: '2026-11-23T10:00:00',
      color: 'var(--edu-success)',
      classNames: ['edu-event-green'],
    });
  });
});
