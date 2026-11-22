import { Component, ElementRef, OnDestroy, afterNextRender, effect, input, output, viewChild } from '@angular/core';
import { isoDate } from '@edu/core';
import { Calendar } from 'fullcalendar';
import dayGridPlugin from 'fullcalendar/daygrid';
import listPlugin from 'fullcalendar/list';
import frLocale from 'fullcalendar/locales/fr';
import breezyTheme from 'fullcalendar/themes/breezy';
import timeGridPlugin from 'fullcalendar/timegrid';
import { CalendarEvent, CalendarRange, toFullCalendarEvent } from './calendar.model';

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
  readonly rangeChange = output<CalendarRange>();
  readonly eventSelect = output<string>();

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
  }

  ngOnDestroy(): void {
    this.calendar?.destroy();
  }

  private create(): void {
    const phone = window.innerWidth < PHONE_WIDTH;
    this.calendar = new Calendar(this.host().nativeElement, {
      plugins: [breezyTheme, timeGridPlugin, dayGridPlugin, listPlugin],
      locale: frLocale,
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
      slotMaxTime: '19:00:00',
      slotDuration: '01:00:00',
      slotHeaderFormat: { hour: '2-digit', minute: '2-digit' },
      eventTimeFormat: { hour: '2-digit', minute: '2-digit' },
      nowIndicator: true,
      dayMaxEvents: 3,
      noEventsText: 'Aucune séance sur cette période.',
      events: this.events().map(toFullCalendarEvent),
      datesSet: (info) => {
        const lastDay = new Date(info.end);
        lastDay.setDate(lastDay.getDate() - 1);
        this.rangeChange.emit({ from: isoDate(info.start), to: isoDate(lastDay) });
      },
      eventClick: (info) => this.eventSelect.emit(info.event.id),
    });
    this.calendar.render();
  }
}
