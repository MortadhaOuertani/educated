import { Component, ElementRef, OnDestroy, afterNextRender, effect, input, output, viewChild } from '@angular/core';
import { isoDate } from '@edu/core';
import { Calendar } from 'fullcalendar';
import dayGridPlugin from 'fullcalendar/daygrid';
import interactionPlugin, { Draggable } from 'fullcalendar/interaction';
import listPlugin from 'fullcalendar/list';
import frLocale from 'fullcalendar/locales/fr';
import breezyTheme from 'fullcalendar/themes/breezy';
import timeGridPlugin from 'fullcalendar/timegrid';
import { CalendarDrop, CalendarEvent, CalendarRange, CalendarSelection, toFullCalendarEvent } from './calendar.model';

/** Under this width the calendar opens on the list view, easier to read on a phone. */
const PHONE_WIDTH = 720;

/**
 * A full-page calendar (FullCalendar 7, MIT licence, "Breezy" theme) with three views: week (hours), month and list.
 * Give it the events of the days it shows; it tells which days it shows (rangeChange) and which event was clicked
 * (eventSelect). In French, weeks start on Monday, Sundays are hidden. Its colours come from our tokens
 * (patterns/_calendar.scss), so it follows light and dark mode.
 */
@Component({
  selector: 'edu-calendar',
  templateUrl: './calendar.component.html',
  host: { class: 'edu-calendar' },
})
export class CalendarComponent implements OnDestroy {
  readonly events = input<CalendarEvent[]>([]);
  /** A day to show ("2026-11-23"): the calendar moves to it whenever it changes. */
  readonly goTo = input<string | null>(null);
  /** Days without classes ("2026-12-25"): red with "Off" in every view. */
  readonly offDays = input<string[]>([]);
  /** When true, a time range drawn with the mouse in the week view is sent as rangeSelect (to create something). */
  readonly selectable = input(false);
  /** When true, items made draggable with dragSource() can be dropped on the week view (itemDrop). */
  readonly droppable = input(false);
  readonly rangeChange = output<CalendarRange>();
  readonly rangeSelect = output<CalendarSelection>();
  readonly eventSelect = output<string>();
  readonly itemDrop = output<CalendarDrop>();

  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private calendar: Calendar | null = null;

  constructor() {
    afterNextRender(() => this.create());
    effect(() => {
      const events = this.events().map(toFullCalendarEvent);
      if (this.calendar) {
        this.calendar.removeAllEvents();
        this.calendar.addEventSource(events);
      }
    });
    effect(() => {
      const hooks = this.offDayHooks(new Set(this.offDays()));
      if (this.calendar) {
        for (const [name, hook] of Object.entries(hooks)) {
          this.calendar.setOption(name as keyof typeof hooks, hook);
        }
      }
    });
    effect(() => {
      const droppable = this.droppable();
      this.calendar?.setOption('droppable', droppable);
    });
    effect(() => {
      const selectable = this.selectable();
      this.calendar?.setOption('selectable', selectable);
    });
    effect(() => {
      const day = this.goTo();
      if (day && this.calendar) {
        this.calendar.gotoDate(day);
      }
    });
  }

  ngOnDestroy(): void {
    this.calendar?.destroy();
  }

  /** The class "edu-day-off" on the header, the hour column and the month cell of each day off ("Off" label on headers and cells). */
  private offDayHooks(off: Set<string>) {
    const mark = (extra: string) => (info: { date: Date }) =>
      off.has(isoDate(info.date)) ? `edu-day-off ${extra}`.trim() : undefined;
    return {
      dayHeaderClass: mark('edu-day-off-label'),
      dayLaneClass: mark(''),
      dayCellClass: mark('edu-day-off-cell'),
    };
  }

  private create(): void {
    const phone = window.innerWidth < PHONE_WIDTH;
    this.calendar = new Calendar(this.host().nativeElement, {
      plugins: [breezyTheme, timeGridPlugin, dayGridPlugin, listPlugin, interactionPlugin],
      locale: frLocale,
      initialDate: this.goTo() ?? undefined,
      initialView: phone ? 'listWeek' : 'timeGridWeek',
      headerToolbar: phone
        ? { start: 'prev,next', center: 'title', end: 'today' }
        : { start: 'today prev,next', center: 'title', end: 'timeGridWeek,dayGridMonth,listWeek' },
      footerToolbar: phone ? { center: 'timeGridDay,listWeek,dayGridMonth' } : false,
      listText: 'Liste',
      firstDay: 1,
      hiddenDays: [0],
      height: '100%',
      expandRows: true,
      allDaySlot: false,
      slotMinTime: '08:00:00',
      slotMaxTime: '21:30:00',
      slotDuration: '01:00:00',
      // Tall enough hours for a 1 h 30 session to show its time, subject and room.
      slotMinHeight: 64,
      slotHeaderFormat: { hour: '2-digit', minute: '2-digit' },
      eventTimeFormat: { hour: '2-digit', minute: '2-digit' },
      nowIndicator: true,
      dayMaxEvents: 3,
      noEventsText: 'Aucune séance sur cette période.',
      events: this.events().map(toFullCalendarEvent),
      ...this.offDayHooks(new Set(this.offDays())),
      datesSet: (info) => {
        const lastDay = new Date(info.end);
        lastDay.setDate(lastDay.getDate() - 1);
        this.rangeChange.emit({ from: isoDate(info.start), to: isoDate(lastDay) });
      },
      eventClick: (info) => this.eventSelect.emit(info.event.id),
      // Drawing a range: within one day, by quarter hours, shown while drawn, then handed to the page.
      selectable: this.selectable(),
      selectMirror: true,
      snapDuration: '00:15:00',
      selectAllow: (span) => !span.allDay && isoDate(span.start) === isoDate(new Date(span.end.getTime() - 1)),
      // An item dragged from outside (dragSource): its data-drop-id, day and start time.
      droppable: this.droppable(),
      drop: (info) => {
        if (!info.allDay && info.draggedEl.dataset['dropId']) {
          this.itemDrop.emit({
            id: info.draggedEl.dataset['dropId'],
            date: isoDate(info.date),
            startTime: hhmm(info.date),
          });
        }
      },
      select: (info) => {
        if (!info.allDay) {
          this.rangeSelect.emit({ date: isoDate(info.start), startTime: hhmm(info.start), endTime: hhmm(info.end) });
        }
        this.calendar?.unselect();
      },
    });
    this.calendar.render();
  }
}

/**
 * Makes the items of a container draggable onto an <edu-calendar [droppable]="true">: each item matching the selector
 * carries data-drop-id (sent back in itemDrop) and data-duration ("01:30", the length drawn while dragging).
 * Returns the function that stops it.
 */
export function dragSource(container: HTMLElement, selector: string): () => void {
  const draggable = new Draggable(container, {
    itemSelector: selector,
    eventData: (el) => ({
      title: el.dataset['title'] ?? '',
      duration: el.dataset['duration'] ?? '01:30',
      create: false,
    }),
  });
  return () => draggable.destroy();
}

/** "09:15" from a local date. */
function hhmm(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
