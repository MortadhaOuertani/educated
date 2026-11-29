/**
 * The colour of an event (see patterns/_calendar.scss). Each page says what its colours mean in a legend:
 * the teacher's sessions are coloured by the state of the call, the student's by the kind of session.
 */
export type CalendarTone = 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'cyan' | 'cancelled';

/** One event of <edu-calendar>: dates and times are local, as the backend sends them. */
export interface CalendarEvent {
  id: string;
  title: string;
  /** Day, "2026-11-23". */
  date: string;
  /** Times, "08:30:00" or "08:30". */
  startTime: string;
  endTime: string;
  tone: CalendarTone;
  /** A planned (not yet published) event: drawn dashed. */
  draft?: boolean;
  /** A zone behind the events (a standard time slot to aim at), not a session: tinted, not clickable. */
  background?: boolean;
}

/** A time range drawn with the mouse in the week view: one day, local times "09:00". */
export interface CalendarSelection {
  date: string;
  startTime: string;
  endTime: string;
}

/** The days shown by the calendar, both included, as ISO dates. */
export interface CalendarRange {
  from: string;
  to: string;
}

/** The token behind each colour, so events follow light and dark mode like the rest of the portal. */
const TONE_COLOUR: Record<CalendarTone, string> = {
  blue: 'var(--edu-primary)',
  green: 'var(--edu-success)',
  amber: 'var(--edu-warning)',
  red: 'var(--edu-danger)',
  violet: 'var(--edu-violet)',
  cyan: 'var(--edu-info)',
  cancelled: 'var(--edu-muted)',
};

/**
 * The event as FullCalendar reads it: start and end as "2026-11-23T08:30:00", the colour (the Breezy theme tints
 * the event from it) and the tone as a CSS class (FullCalendar 7 reads "className"; used to strike cancelled sessions through).
 */
export function toFullCalendarEvent(event: CalendarEvent): {
  id: string;
  title: string;
  start: string;
  end: string;
  color: string;
  className: string;
  display?: 'background';
} {
  return {
    id: event.id,
    title: event.title,
    start: `${event.date}T${event.startTime}`,
    end: `${event.date}T${event.endTime}`,
    color: TONE_COLOUR[event.tone],
    className: event.background
      ? `edu-slot-zone edu-slot-zone-${event.tone}`
      : event.draft
        ? `edu-event-${event.tone} edu-event-draft`
        : `edu-event-${event.tone}`,
    ...(event.background ? { display: 'background' as const } : {}),
  };
}

/** An item dropped on the calendar (dragSource): its data-drop-id, the day and the start time ("09:15"). */
export interface CalendarDrop {
  id: string;
  date: string;
  startTime: string;
}
