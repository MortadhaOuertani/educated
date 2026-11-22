import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ApiService,
  PUBLICATION_STATUS,
  SESSION_TYPE,
  SessionService,
  addDays,
  errorMessage,
  isoDate,
  PeriodPart,
  mondayOf,
  shortTime,
} from '@edu/core';
import { CurrentYearService } from '../../core/current-year.service';
import {
  ClassAssignment,
  DAYS,
  RoomOption,
  Session,
  Slot,
  TimeSlot,
  Timetable,
  WEEK_PATTERN,
  sortSlots,
} from './timetables.model';

/**
 * Emplois du temps: the timetables of a class (build a new version slot by slot, then publish it) and the sessions
 * of a week (cancel one).
 */
@Component({
  selector: 'edu-timetables-page',
  imports: [DatePipe, FormsModule],
  templateUrl: './timetables.page.html',
})
export class TimetablesPage {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

  protected readonly year = inject(CurrentYearService);
  protected readonly publication = PUBLICATION_STATUS;
  protected readonly sessionTypes = SESSION_TYPE;
  protected readonly days = DAYS;
  protected readonly dayKeys = Object.keys(DAYS).slice(0, 6);
  protected readonly weekPatterns = WEEK_PATTERN;
  protected readonly time = shortTime;
  protected readonly sorted = sortSlots;
  protected readonly canCancel = this.session.can('SessionOccurrence', 'WRITE');
  protected readonly canCreate = this.session.can('Timetable', 'CREATE');
  protected readonly canEdit = this.session.can('Timetable', 'WRITE');

  /** Where each timetable's week is copied when published: '' (whole semester), 'P1', 'P2' or 'WEEKS'. */
  protected readonly target: Record<string, string> = {};
  /** The chosen week numbers when the target is 'WEEKS', as typed ("1, 2, 5"). */
  protected readonly weeks: Record<string, string> = {};
  protected readonly monday = signal(mondayOf(new Date()));
  protected readonly timetables = signal<Timetable[]>([]);
  protected readonly sessions = signal<Session[]>([]);
  protected readonly timeSlots = signal<TimeSlot[]>([]);
  protected readonly assignments = signal<ClassAssignment[]>([]);
  protected readonly rooms = signal<RoomOption[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly periods = computed(() => this.year.year()?.periods ?? []);
  protected readonly draft = computed(() => this.timetables().find((t) => t.status === 'DRAFT') ?? null);

  protected classId = '';
  protected newPeriodId = '';
  protected newSlot = {
    teachingAssignmentId: '',
    dayOfWeek: 'MONDAY',
    timeSlotCode: '',
    roomId: '',
    weekPattern: 'EVERY_WEEK',
  };

  constructor() {
    this.year.load();
    this.api.get<TimeSlot[]>('/emploidutemps/time-slots').subscribe({
      next: (list) => this.timeSlots.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<RoomOption[]>('/parametrage/rooms').subscribe({
      next: (list) => this.rooms.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected load(): void {
    this.notice.set(null);
    if (!this.classId) {
      return;
    }
    this.loadTimetables();
    this.loadSessions();
    this.api.get<ClassAssignment[]>('/pedagogie/assignments', { schoolClassId: this.classId }).subscribe({
      next: (list) => this.assignments.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected moveWeek(days: number): void {
    this.monday.set(addDays(this.monday(), days));
    this.loadSessions();
  }

  protected createTimetable(): void {
    const body = { schoolClassId: this.classId, academicPeriodId: this.newPeriodId };
    this.api.post('/emploidutemps/timetables', body).subscribe({
      next: () => {
        this.done('Nouvelle version créée en brouillon : ajoutez ses créneaux puis publiez-la.');
        this.loadTimetables();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected addSlot(timetable: Timetable): void {
    const s = this.newSlot;
    const body = {
      teachingAssignmentId: s.teachingAssignmentId,
      dayOfWeek: s.dayOfWeek,
      timeSlotCode: s.timeSlotCode,
      roomId: s.roomId || null,
      weekPattern: s.weekPattern,
    };
    this.api.post(`/emploidutemps/timetables/${timetable.id}/slots`, body).subscribe({
      next: () => {
        this.done('Créneau ajouté.');
        this.loadTimetables();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected removeSlot(timetable: Timetable, slot: Slot): void {
    this.api.delete(`/emploidutemps/timetables/${timetable.id}/slots/${slot.id}`).subscribe({
      next: () => this.loadTimetables(),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  /** The two halves of the timetable's semester (P1 and P2), with their week numbers and dates. */
  protected partsOf(timetable: Timetable): PeriodPart[] {
    return this.year.year()?.periods?.find((p) => p.id === timetable.academicPeriodId)?.parts ?? [];
  }

  /**
   * Publishes the timetable's week onto the chosen weeks: the whole semester, P1, P2 or a list of week numbers.
   * A published timetable can be published again the same way to copy its week onto other weeks.
   */
  protected publish(timetable: Timetable): void {
    const target = this.target[timetable.id] ?? '';
    const body =
      target === 'WEEKS'
        ? {
            weeks: (this.weeks[timetable.id] ?? '')
              .split(/[\s,;]+/)
              .filter(Boolean)
              .map(Number),
          }
        : { part: target || null };
    this.api.post(`/emploidutemps/timetables/${timetable.id}/publish`, body).subscribe({
      next: () => {
        this.done('Emploi du temps publié : les séances sont créées et visibles par les apprenants.');
        this.loadTimetables();
        this.loadSessions();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected cancel(session: Session): void {
    this.api.post(`/emploidutemps/sessions/${session.id}/cancel`, { reason: 'Annulée par la scolarité' }).subscribe({
      next: () => this.loadSessions(),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private done(message: string): void {
    this.error.set(null);
    this.notice.set(message);
  }

  private loadTimetables(): void {
    this.api.get<Timetable[]>('/emploidutemps/timetables', { schoolClassId: this.classId }).subscribe({
      next: (list) => this.timetables.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadSessions(): void {
    if (!this.classId) {
      return;
    }
    const query = { schoolClassId: this.classId, from: isoDate(this.monday()), to: isoDate(addDays(this.monday(), 6)) };
    this.api.get<Session[]>('/emploidutemps/sessions', query).subscribe({
      next: (list) => this.sessions.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
