import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ApiService, SessionService, errorMessage, shortTime } from '@edu/core';
import { CalendarComponent, CalendarRange, ComboOption, ComboboxComponent, IconComponent, toastSignal } from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import { Closure, RoomOption, Session, TeacherOption, daysOf, toEvent } from './timetables.model';

type View = 'teacher' | 'class' | 'room';

const TEXT: Record<View, { title: string; label: string; ask: string }> = {
  teacher: {
    title: 'Calendrier des enseignants',
    label: 'Enseignant',
    ask: 'Sélectionnez un enseignant pour afficher ses séances.',
  },
  class: {
    title: 'Planification des classes',
    label: 'Classe',
    ask: 'Sélectionnez une classe pour afficher ses séances.',
  },
  room: { title: 'Planification des salles', label: 'Salle', ask: 'Sélectionnez une salle pour afficher ses séances.' },
};

/** The published sessions of one teacher, one class or one room (route data `view`), in a calendar. */
@Component({
  selector: 'edu-planning-page',
  imports: [CalendarComponent, ComboboxComponent, DatePipe, IconComponent],
  templateUrl: './planning.page.html',
})
export class PlanningPage {
  protected readonly session = inject(SessionService);
  protected readonly year = inject(CurrentYearService);
  private readonly api = inject(ApiService);

  protected readonly view: View = inject(ActivatedRoute).snapshot.data['view'] ?? 'teacher';
  protected readonly text = TEXT[this.view];
  protected readonly time = shortTime;
  protected readonly chosen = signal('');
  private readonly teachers = signal<TeacherOption[]>([]);
  private readonly rooms = signal<RoomOption[]>([]);
  private readonly sessions = signal<Session[]>([]);
  protected readonly offDays = signal<string[]>([]);
  protected readonly selected = signal<Session | null>(null);
  protected readonly error = toastSignal('error');
  private range: CalendarRange | null = null;

  protected readonly options = computed<ComboOption[]>(() =>
    this.view === 'teacher'
      ? this.teachers().map((t) => ({
          value: t.id,
          label: `${(t.person.lastName ?? '').toUpperCase()} ${t.person.firstName ?? ''}`.trim(),
        }))
      : this.view === 'class'
        ? this.year.classes().map((c) => ({ value: c.id, label: c.code }))
        : this.rooms().map((r) => ({ value: r.id, label: r.code })),
  );
  /** A class shows its teachers on its sessions; a teacher or a room shows the classes. */
  protected readonly events = computed(() =>
    this.chosen() ? this.sessions().map((s) => toEvent(s, this.view === 'class' ? 'class' : 'teacher')) : [],
  );

  constructor() {
    this.year.load();
    if (this.view === 'teacher') {
      this.load<TeacherOption[]>('/pedagogie/teachers', this.teachers);
    }
    if (this.view === 'room') {
      this.load<RoomOption[]>('/parametrage/rooms', this.rooms);
    }
    if (this.session.can('CalendarClosure', 'READ')) {
      this.api.get<Closure[]>('/emploidutemps/calendar-closures').subscribe({
        next: (list) => this.offDays.set(list.flatMap((c) => daysOf(c.startDate, c.endDate))),
      });
    }
  }

  protected choose(id: string): void {
    this.chosen.set(id);
    this.selected.set(null);
    this.loadSessions();
  }

  protected showRange(range: CalendarRange): void {
    this.range = range;
    this.loadSessions();
  }

  protected select(id: string): void {
    this.selected.set(this.sessions().find((s) => s.id === id) ?? null);
  }

  private loadSessions(): void {
    const id = this.chosen();
    if (!id || !this.range) {
      this.sessions.set([]);
      return;
    }
    const query: Record<string, string> = { from: this.range.from, to: this.range.to };
    if (this.view === 'teacher') {
      query['teacherId'] = id;
    } else if (this.view === 'class') {
      query['schoolClassId'] = id;
    }
    this.api.get<Session[]>('/emploidutemps/sessions', query).subscribe({
      // A room: every session of the days, kept when it is in that room.
      next: (list) => this.sessions.set(this.view === 'room' ? list.filter((s) => s.roomId === id) : list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private load<T>(path: string, target: { set(value: T): void }): void {
    this.api.get<T>(path).subscribe({
      next: (value) => target.set(value),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
