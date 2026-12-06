import { DatePipe, LowerCasePipe } from '@angular/common';
import { Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  ApiService,
  PUBLICATION_STATUS,
  SESSION_TYPE,
  SessionService,
  errorMessage,
  PeriodPart,
  isoDate,
  shortTime,
  activeOnly,
} from '@edu/core';
import { CalendarComponent, CalendarDrop, CalendarEvent, CalendarRange, CalendarSelection, ComboOption, ComboboxComponent, ConfirmService, FilterBarComponent, FilterField, FilterValues, IconComponent, IconName, ModalComponent, applyFilters, dragSource, optionsOf, EmptyStateComponent, RowAction, RowActionsComponent, toastSignal } from '@edu/ui';
import { Observable, map, of, switchMap } from 'rxjs';
import { CurrentYearService } from '../../core/current-year.service';
import {
  ClassAssignment,
  Closure,
  DAYS,
  HourVolume,
  LevelOption,
  RoomOption,
  SESSION_STATE,
  Session,
  SessionCriteria,
  SessionState,
  Slot,
  SubjectOption,
  TeacherOption,
  TimeSlot,
  Timetable,
  WEEK_PATTERN,
  dayOfWeek,
  daysOf,
  draftEvents,
  hasState,
  hoursText,
  matches,
  monthsOf,
  plannedWeeks,
  publishedWeeks,
  sortSlots,
  toEvent,
  weekNumberOf,
  weeksLabel,
  weeksOf,
  deleteEverythingMessage,
} from './timetables.model';
import { RHYTHM, Rhythm, droppedTimes, spreadDraft } from './spread.model';
import { RecordActions } from '../../shared/record-actions.service';

/**
 * Emplois du temps, built like a planning board:
 * - on top, the timetable being built (name, semester, first and last day of its calendar): the draft version of the
 *   chosen class for that semester, changed as it is typed;
 * - a "Filtre" section (level, teacher, class, subject, room, states of the sessions) for what the calendar shows;
 * - the calendar, always shown: published sessions, plus the draft's slots dashed in amber. Drawing a time range with
 *   the mouse opens "Nouvelle séance", which adds a weekly slot to the class's draft (created on the first one).
 * The versions (slots list, publication) stay in a pop-up opened from the page head.
 */
@Component({
  selector: 'edu-timetables-page',
  imports: [
    RowActionsComponent,
    EmptyStateComponent,
    DatePipe,
    LowerCasePipe,
    FormsModule,
    ComboboxComponent,
    CalendarComponent,
    IconComponent,
    ModalComponent,
    FilterBarComponent,
    RouterLink,
  ],
  templateUrl: './timetables.page.html',
})
export class TimetablesPage {
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  private readonly confirm = inject(ConfirmService);
  private readonly session = inject(SessionService);

  protected readonly year = inject(CurrentYearService);
  protected readonly publication = PUBLICATION_STATUS;
  protected readonly sessionTypes = SESSION_TYPE;
  protected readonly days = DAYS;
  protected readonly dayKeys = Object.keys(DAYS).slice(0, 6);
  protected readonly weekPatterns = WEEK_PATTERN;
  protected readonly time = shortTime;
  protected readonly sorted = sortSlots;
  protected readonly dayOf = dayOfWeek;
  protected readonly weeksText = weeksLabel;
  protected readonly canCancel = this.session.can('SessionOccurrence', 'WRITE');
  protected readonly canCreate = this.session.can('Timetable', 'CREATE');
  protected readonly canEdit = this.session.can('Timetable', 'WRITE');

  // ---- The timetable being built ----
  protected readonly name = signal('');
  protected readonly periodId = signal('');
  protected readonly validFrom = signal('');
  protected readonly validTo = signal('');

  // ---- Filtre ----
  protected readonly filterOpen = signal(true);
  protected readonly levelId = signal('');
  protected readonly classId = signal('');
  protected readonly teacherId = signal('');
  protected readonly subjectCode = signal('');
  protected readonly roomId = signal('');
  protected readonly states = signal<SessionState[]>([]);
  protected readonly stateLabels = SESSION_STATE;
  protected readonly stateKeys = Object.keys(SESSION_STATE) as SessionState[];
  /** The calendar colour of each state, for the dot of its chip (the chips are the legend). */
  protected readonly toneKey: Record<SessionState, string> = {
    SCHEDULED: 'blue',
    DONE: 'green',
    TEACHER_ABSENT: 'red',
    CANCELLED: 'cancelled',
    MAKE_UP: 'violet',
  };
  /** The state a session's card shows (cancelled and absent first, then make-up, then its status). */
  protected sessionState(s: Session): SessionState {
    return s.status === 'CANCELLED' || s.status === 'TEACHER_ABSENT' || s.status === 'DONE'
      ? (s.status as SessionState)
      : s.makeUp
        ? 'MAKE_UP'
        : 'SCHEDULED';
  }

  protected sessionTone(s: Session): string {
    return this.toneKey[this.sessionState(s)];
  }

  /** The icon of each state on its filter chip. */
  protected readonly stateIcon: Record<SessionState, IconName> = {
    SCHEDULED: 'calendar',
    DONE: 'check',
    TEACHER_ABSENT: 'user',
    CANCELLED: 'ban',
    MAKE_UP: 'refresh',
  };

  protected readonly levels = signal<LevelOption[]>([]);
  protected readonly subjects = signal<SubjectOption[]>([]);
  protected readonly teachers = signal<TeacherOption[]>([]);
  protected readonly rooms = signal<RoomOption[]>([]);
  protected readonly timeSlots = signal<TimeSlot[]>([]);
  protected readonly assignments = signal<ClassAssignment[]>([]);
  protected readonly timetables = signal<Timetable[]>([]);
  protected readonly sessions = signal<Session[]>([]);
  /** Days without classes (public holidays, vacations), shown in red "Off" in the calendar. */
  protected readonly offDays = signal<string[]>([]);
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');

  protected readonly periods = computed(() => this.year.year()?.periods ?? []);
  protected readonly period = computed(() => this.periods().find((p) => p.id === this.periodId()) ?? null);
  /** Classes of the chosen level (all when no level). */
  protected readonly classOptions = computed(() =>
    this.year.classes().filter((c) => !this.levelId() || c.studyLevelId === this.levelId()),
  );
  // Choices of the filter's searchable lists.
  protected readonly levelOptions = computed<ComboOption[]>(() =>
    this.levels().map((l) => ({ value: l.id, label: l.code })),
  );
  protected readonly classComboOptions = computed<ComboOption[]>(() => {
    const levels = Object.fromEntries(this.levels().map((l) => [l.id, l.code]));
    return this.classOptions().map((c) => ({ value: c.id, label: c.code, hint: levels[c.studyLevelId] ?? null }));
  });
  protected readonly teacherOptions = computed<ComboOption[]>(() =>
    this.teachers().map((t) => ({ value: t.id, label: this.teacherName(t) })),
  );
  protected readonly subjectOptions = computed<ComboOption[]>(() =>
    this.subjects().map((m) => ({ value: m.code, label: m.name.fr ?? m.code, hint: m.code })),
  );
  protected readonly roomOptions = computed<ComboOption[]>(() =>
    this.rooms().map((r) => ({ value: r.id, label: r.code })),
  );
  private readonly levelOf = computed(() => Object.fromEntries(this.year.classes().map((c) => [c.id, c.studyLevelId])));
  private readonly criteria = computed<SessionCriteria>(() => ({
    levelId: this.levelId(),
    classId: this.classId(),
    teacherId: this.teacherId(),
    subjectCode: this.subjectCode(),
    roomId: this.roomId(),
  }));
  /** Whether a filter (level, class, teacher, subject or room) is chosen: until then the calendar stays empty. */
  protected readonly filtering = computed(() => Object.values(this.criteria()).some(Boolean));
  /** Sessions matching the filters, inside the timetable's calendar (any state); none without a filter. */
  private readonly matching = computed(() => {
    const from = this.validFrom();
    const to = this.validTo();
    if (!this.filtering()) {
      return [];
    }
    return this.sessions().filter(
      (s) => matches(s, this.criteria(), this.levelOf()) && (!from || s.date >= from) && (!to || s.date <= to),
    );
  });
  protected readonly stateCounts = computed(() =>
    Object.fromEntries(this.stateKeys.map((k) => [k, this.matching().filter((s) => hasState(s, [k])).length])),
  );
  protected readonly shownSessions = computed(() => this.matching().filter((s) => hasState(s, this.states())));

  /** The chosen class's draft for the chosen semester: where new sessions go. */
  protected readonly draft = computed(
    () => this.timetables().find((t) => t.status === 'DRAFT' && t.academicPeriodId === this.periodId()) ?? null,
  );
  /** The days the calendar shows; empty until it is drawn. */
  private readonly shownDays = signal<string[]>([]);
  private readonly sessionEvents = computed(() => {
    const by = this.classId() ? 'class' : 'teacher';
    const sessions = this.shownSessions().map((s) => toEvent(s, by));
    const draft = this.draft();
    if (!draft || this.states().length > 0) {
      return sessions;
    }
    // Publishing skips days off, so the draft's slots are not drawn on them either.
    const off = new Set(this.offDays());
    return [
      ...sessions,
      ...draftEvents(
        draft,
        this.shownDays().filter((day) => !off.has(day)),
        (day) => weekNumberOf(weeksOf(this.partsOf(draft), draft.validFrom, draft.validTo), day),
        // A draft session already published on its own shows as its real session only.
      ).filter((e) => !this.publishedKeys().has(e.id.split(':').slice(1).join('@'))),
    ];
  });
  /** A card is being dragged: the standard time slots show as coloured zones to aim at. */
  protected readonly dragging = signal(false);
  /** The standard time slots of the shown days (not the days off): green by day, amber in the evening. */
  private readonly slotZones = computed<CalendarEvent[]>(() => {
    const off = new Set(this.offDays());
    return this.shownDays()
      .filter((day) => !off.has(day))
      .flatMap((day) =>
        this.timeSlots().map((t) => ({
          id: `zone:${t.code}:${day}`,
          title: `${t.code} · ${shortTime(t.startTime)}–${shortTime(t.endTime)}`,
          date: day,
          startTime: t.startTime,
          endTime: t.endTime,
          tone: t.type === 'EVENING' ? ('amber' as const) : ('green' as const),
          background: true,
        })),
      );
  });
  protected readonly events = computed(() =>
    this.classMode && (this.dragging() || this.pickedCard())
      ? [...this.slotZones(), ...this.sessionEvents()]
      : this.sessionEvents(),
  );
  protected readonly activeFilters = computed(
    () => Object.values(this.criteria()).filter(Boolean).length + this.states().length,
  );
  /** The calendar opens on the timetable's first day when today is outside it. */
  protected readonly jumpTo = computed(() => {
    const today = isoDate(new Date());
    const from = this.validFrom();
    return from && (today < from || (this.validTo() && today > this.validTo())) ? from : null;
  });

  protected readonly selected = signal<Session | null>(null);
  /** The clicked draft session; `published` when that day already has its real session. */
  protected readonly selectedSlot = signal<{ slot: Slot; date: string; published: boolean } | null>(null);
  protected readonly publishSlotOpen = signal(false);
  /** "slotId@date" of the sessions already created from a timetable slot. */
  private readonly publishedKeys = computed(
    () =>
      new Set(
        this.sessions()
          .filter((s) => s.slotId)
          .map((s) => `${s.slotId}@${s.date}`),
      ),
  );
  private range: CalendarRange | null = null;

  // ---- One class's timetable (opened from the list: ?classe=…&periode=…) ----
  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  /** Opened from the list on one class: no filter section, a week strip and the subjects to place. */
  protected readonly classMode = !!this.query.get('classe');
  protected readonly hours = hoursText;
  /** A day the week strip asks the calendar to show. */
  protected readonly goToDay = signal<string | null>(null);
  protected readonly months = computed(() => monthsOf(this.newWeeks()));
  /** Weeks with sessions already (published), and weeks the timetables of the semester plan. */
  protected readonly publishedWeekSet = computed(() =>
    publishedWeeks(
      // An archived version's sessions were replaced when the next one was published.
      this.timetables()
        .filter((t) => t.academicPeriodId === this.periodId() && t.status !== 'ARCHIVED')
        .flatMap((t) => t.sessionDates ?? []),
      this.newWeeks(),
    ),
  );
  protected readonly plannedWeekSet = computed(() => {
    const planned = new Set<number>();
    this.timetables()
      .filter((t) => t.academicPeriodId === this.periodId() && t.status !== 'ARCHIVED')
      .forEach((t) => plannedWeeks(t, this.newWeeks()).forEach((n) => planned.add(n)));
    return planned;
  });
  /** The semester week the calendar shows. */
  protected readonly shownWeek = computed(() => {
    const first = this.shownDays()[0];
    return first ? weekNumberOf(this.newWeeks(), first) : null;
  });
  protected readonly volumes = signal<HourVolume[]>([]);
  protected readonly hidePlanned = signal(true);
  protected readonly cardSearch = signal('');
  /** The class's subjects as cards: hours scheduled out of planned, teacher and kind of session. */
  protected readonly cards = computed(() => {
    const byAssignment = new Map(this.volumes().map((v) => [v.teachingAssignmentId, v]));
    const words = this.cardSearch().toLowerCase().trim();
    return this.assignments()
      .map((a) => {
        const v = byAssignment.get(a.id);
        const planned = v?.plannedHours ?? 0;
        const scheduled = v?.scheduledHours ?? 0;
        return {
          assignment: a,
          planned,
          scheduled,
          remaining: Math.max(0, v?.remainingHours ?? planned - scheduled),
          percent: planned > 0 ? Math.min(100, Math.round((scheduled / planned) * 100)) : 0,
        };
      })
      .filter((c) => !this.hidePlanned() || c.planned === 0 || c.scheduled < c.planned)
      .filter(
        (c) =>
          !words ||
          `${c.assignment.subjectName.fr ?? ''} ${c.assignment.teacherName ?? ''}`.toLowerCase().includes(words),
      );
  });
  private readonly cardsBox = viewChild<ElementRef<HTMLElement>>('cardsBox');

  // ---- Nouvelle séance (drawn in the calendar) ----
  protected readonly creatingSession = signal(false);
  protected readonly newAssignments = signal<ClassAssignment[]>([]);
  protected readonly newWeeks = computed(() => weeksOf(this.periodParts(), this.validFrom(), this.validTo()));
  /** 'once' = only on the drawn day; 'weeks' = in the week template, spread later with « Dupliquer ». */
  protected readonly newMode = signal<'once' | 'weeks'>('weeks');
  /** The semester week of the drawn day (null outside the semester). */
  protected readonly newDayWeek = computed(() => (this.newDay() ? weekNumberOf(this.newWeeks(), this.newDay()) : null));
  /** "Samedi": the day drawn in the calendar. */
  protected readonly newDay = signal('');
  protected readonly newDayName = computed(() => (this.newDay() ? DAYS[dayOfWeek(this.newDay())] : 'Jour'));
  /** The semester's parts (P1, P2) of the chosen period, for the week choice. */
  protected readonly periodParts = computed(() => this.period()?.parts ?? []);
  protected newSession = {
    classId: '',
    teachingAssignmentId: '',
    roomId: '',
    date: '',
    startTime: '',
    endTime: '',
    weekPattern: 'EVERY_WEEK',
  };

  // ---- Versions (pop-ups) ----
  protected readonly versionFields = computed<FilterField[]>(() => [
    { key: 'name', label: 'Nom' },
    { key: 'versionNumber', label: 'Version' },
    {
      key: 'academicPeriodId',
      label: 'Semestre',
      type: 'select',
      options: this.periods().map((p) => ({ value: p.id, label: p.code })),
    },
    { key: 'status', label: 'Statut', type: 'select', options: optionsOf(PUBLICATION_STATUS) },
  ]);
  protected readonly versionFilters = signal<FilterValues>({});
  protected readonly shownTimetables = computed(() =>
    applyFilters(this.timetables(), this.versionFields(), this.versionFilters()),
  );
  protected readonly slotFields: FilterField[] = [
    { key: 'dayOfWeek', label: 'Jour', type: 'select', options: optionsOf(DAYS) },
    { key: 'startTime', label: 'Heure' },
    { key: 'subjectName', label: 'Matière' },
    { key: 'teacherName', label: 'Enseignant' },
    { key: 'roomCode', label: 'Salle' },
    { key: 'weekPattern', label: 'Rythme', type: 'select', options: optionsOf(WEEK_PATTERN) },
  ];
  protected readonly slotFilters = signal<FilterValues>({});
  /** The version whose slots (or publication) are open in a pop-up; it follows the reloaded list. */
  private readonly currentId = signal<string | null>(null);
  protected readonly current = computed(() => this.timetables().find((t) => t.id === this.currentId()) ?? null);
  protected readonly shownSlots = computed(() =>
    applyFilters(sortSlots(this.current()?.slots ?? []), this.slotFields, this.slotFilters()),
  );
  protected readonly slotsOpen = signal(false);
  protected readonly versionsOpen = signal(false);
  protected readonly publishOpen = signal(false);
  protected readonly creatingVersion = signal(false);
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
    // The semester of today (or the first one) once the year is known, and again when another year is chosen.
    effect(() => {
      const periods = this.periods();
      const periodId = this.periodId();
      if (!periods.some((p) => p.id === periodId) && periods.length > 0) {
        const today = isoDate(new Date());
        const current =
          periods.find((p) => p.id === this.query.get('periode')) ??
          periods.find((p) => p.startDate <= today && today <= p.endDate) ??
          periods[0];
        untracked(() => this.choosePeriod(current.id));
      }
    });
    // The subject cards can be dragged onto the calendar; while one is held, the time slots show as zones.
    effect((onCleanup) => {
      const box = this.cardsBox();
      if (box) {
        const stopDrag = dragSource(box.nativeElement, '.tt-card');
        const start = (e: PointerEvent) => {
          if ((e.target as HTMLElement).closest('.tt-card') && !(e.target as HTMLElement).closest('button, select')) {
            this.dragging.set(true);
          }
        };
        // After the drop has been handled.
        const end = () => setTimeout(() => this.dragging.set(false));
        box.nativeElement.addEventListener('pointerdown', start);
        window.addEventListener('pointerup', end);
        onCleanup(() => {
          stopDrag();
          box.nativeElement.removeEventListener('pointerdown', start);
          window.removeEventListener('pointerup', end);
        });
      }
    });
    // Another year chosen in the top bar: a class of the year left is no longer offered.
    effect(() => {
      const classes = this.year.classes();
      const classId = untracked(this.classId);
      if (classes.length > 0 && classId && !classes.some((c) => c.id === classId)) {
        untracked(() => this.chooseClass(''));
      }
    });
    // Opened from the list (/emplois-du-temps/classe?classe=…): that class is chosen once the year's classes are known.
    const fromClass = this.query.get('classe');
    if (fromClass) {
      effect(() => {
        if (!this.classId() && this.year.classes().some((c) => c.id === fromClass)) {
          untracked(() => this.chooseClass(fromClass));
        }
      });
    }
    this.load<TimeSlot[]>('/emploidutemps/time-slots', this.timeSlots);
    this.load<TeacherOption[]>('/pedagogie/teachers', this.teachers);
    this.load<RoomOption[]>('/parametrage/rooms', { set: (list) => this.rooms.set(activeOnly(list)) });
    this.load<LevelOption[]>('/parametrage/study-levels', this.levels);
    this.load<SubjectOption[]>('/pedagogie/subjects', this.subjects);
    if (this.session.can('CalendarClosure', 'READ')) {
      this.api.get<Closure[]>('/emploidutemps/calendar-closures').subscribe({
        next: (list) => this.offDays.set(list.flatMap((c) => daysOf(c.startDate, c.endDate))),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  // ---- The timetable being built ----

  protected choosePeriod(id: string): void {
    this.periodId.set(id);
    this.fillHeader();
  }

  /** Name and calendar of the class's draft for the semester; otherwise the semester's dates and a default name. */
  private fillHeader(): void {
    const draft = this.draft();
    const period = this.period();
    if (draft) {
      this.name.set(draft.name);
      this.validFrom.set(draft.validFrom);
      this.validTo.set(draft.validTo);
    } else if (period) {
      const schoolClass = this.year.classes().find((c) => c.id === this.classId());
      this.name.set(
        schoolClass ? `${schoolClass.code} - ${period.code}` : this.name() || `Emploi du temps ${period.code}`,
      );
      this.validFrom.set(period.startDate);
      this.validTo.set(period.endDate);
    }
  }

  /** Name or dates changed: saved at once on the draft (when there is one), otherwise used to create it. */
  protected saveHeader(): void {
    const draft = this.draft();
    if (!draft || !this.canEdit || !this.headerValid()) {
      return;
    }
    const body = { name: this.name().trim(), validFrom: this.validFrom(), validTo: this.validTo() };
    this.api.put<Timetable>(`/emploidutemps/timetables/${draft.id}`, body).subscribe({
      next: (saved) => this.timetables.update((list) => list.map((t) => (t.id === saved.id ? saved : t))),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected headerValid(): boolean {
    return !!this.name().trim() && !!this.periodId() && !!this.validFrom() && this.validFrom() <= this.validTo();
  }

  // ---- Filtre ----

  protected chooseLevel(id: string): void {
    this.levelId.set(id);
    this.loadSessions();
    const schoolClass = this.year.classes().find((c) => c.id === this.classId());
    if (id && schoolClass && schoolClass.studyLevelId !== id) {
      this.chooseClass('');
    }
  }

  protected chooseClass(id: string): void {
    this.classId.set(id);
    this.selected.set(null);
    this.selectedSlot.set(null);
    this.timetables.set([]);
    this.assignments.set([]);
    if (id) {
      this.loadTimetables(() => this.fillHeader());
      this.api.get<ClassAssignment[]>('/pedagogie/assignments', { schoolClassId: id }).subscribe({
        next: (list) => this.assignments.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
      this.loadVolumes();
    } else {
      this.fillHeader();
    }
    this.loadSessions();
  }

  protected chooseTeacher(id: string): void {
    this.teacherId.set(id);
    this.loadSessions();
  }

  protected chooseSubject(code: string): void {
    this.subjectCode.set(code);
    this.loadSessions();
  }

  protected chooseRoom(id: string): void {
    this.roomId.set(id);
    this.loadSessions();
  }

  protected toggleState(state: SessionState): void {
    this.states.update((list) => (list.includes(state) ? list.filter((s) => s !== state) : [...list, state]));
  }

  protected resetFilters(): void {
    this.levelId.set('');
    this.teacherId.set('');
    this.subjectCode.set('');
    this.roomId.set('');
    this.states.set([]);
    this.chooseClass('');
  }

  protected teacherName(t: TeacherOption): string {
    return [t.person.lastName, t.person.firstName].filter(Boolean).join(' ');
  }

  // ---- Calendar ----

  /** The calendar moved to other days: load their sessions. */
  protected showRange(range: CalendarRange): void {
    this.range = range;
    this.shownDays.set(daysOf(range.from, range.to));
    this.loadSessions();
  }

  protected select(id: string): void {
    if (id.startsWith('slot:')) {
      const [, slotId, date] = id.split(':');
      const slot = this.draft()?.slots.find((s) => s.id === slotId);
      this.selected.set(null);
      this.selectedSlot.set(slot ? { slot, date, published: this.publishedKeys().has(`${slot.id}@${date}`) } : null);
      return;
    }
    this.selectedSlot.set(null);
    this.selected.set(this.sessions().find((s) => s.id === id) ?? null);
  }

  /** Shows a week of the semester in the calendar. */
  protected goToWeek(start: string): void {
    // Set to null first so choosing the same week again still moves the calendar.
    this.goToDay.set(null);
    queueMicrotask(() => this.goToDay.set(start));
  }

  /** A subject card dropped on the calendar: "Nouvelle séance" with that subject, 1 h 30 from the drop. */
  /** A subject card dropped on the calendar: the session goes in the week template at once (no pop-up). */
  protected dropCard(drop: CalendarDrop): void {
    this.placeSession(drop.id, drop.date, droppedTimes(drop.startTime, this.timeSlots()));
  }

  /** The card clicked last: drawing a duration in the calendar places that subject. */
  protected readonly pickedCard = signal<string | null>(null);

  protected pickCard(assignmentId: string): void {
    this.pickedCard.set(this.pickedCard() === assignmentId ? null : assignmentId);
  }

  /**
   * Puts a session of a subject in the class's week template: the class's default room, no weeks yet (« Dupliquer »
   * gives them). On a time the class already has, it offers to alternate the two subjects one week out of two.
   */
  private placeSession(
    assignmentId: string,
    date: string,
    times: { startTime: string; endTime: string },
    shareWeeks = false,
  ): void {
    const classId = this.classId();
    if (!this.headerValid()) {
      this.error.set("Complétez le nom et les dates de l'emploi du temps.");
      return;
    }
    const slot = {
      teachingAssignmentId: assignmentId,
      roomId: this.defaultRoomOf(classId) || null,
      dayOfWeek: dayOfWeek(date),
      startTime: times.startTime,
      endTime: times.endTime,
      weekPattern: 'EVERY_WEEK',
      weeks: [],
      shareWeeks,
    };
    this.draftOf(classId)
      .pipe(switchMap((draft) => this.api.post(`/emploidutemps/timetables/${draft.id}/slots`, slot)))
      .subscribe({
        next: () => {
          const subject = this.assignments().find((a) => a.id === assignmentId)?.subjectName.fr ?? 'Séance';
          this.done(`${subject} placée ${DAYS[dayOfWeek(date)].toLowerCase()} ${times.startTime}–${times.endTime}.`);
          this.loadTimetables();
        },
        error: async (e) => {
          const code = (e as { error?: { code?: string } })?.error?.code;
          if (code === 'slot.conflict' && !shareWeeks && (await this.askAlternate())) {
            this.placeSession(assignmentId, date, times, true);
          } else {
            this.error.set(errorMessage(e));
          }
        },
      });
  }

  private askAlternate(): Promise<boolean> {
    return this.confirm.ask({
      title: 'Créneau déjà occupé',
      message:
        'La classe a déjà une séance à cette heure. Vous pouvez faire alterner les deux matières : quand vous ' +
        'dupliquerez l’emploi du temps, l’une prendra les semaines A (S1, S3…), l’autre les semaines B (S2, S4…).',
      confirmLabel: 'Alterner une semaine sur deux',
    });
  }

  /** A time range drawn in the calendar: "Nouvelle séance", filled from the filters (or the dropped subject). */
  protected startSession(range: CalendarSelection, assignmentId?: string): void {
    if (this.classMode) {
      // On a class's timetable: the subject picked on the right goes there directly.
      const picked = assignmentId ?? this.pickedCard();
      if (picked) {
        this.placeSession(picked, range.date, { startTime: range.startTime, endTime: range.endTime });
      } else {
        this.notice.set(
          'Choisissez une matière à droite (crayon), puis tracez sa durée ; ou glissez directement sa carte.',
        );
      }
      return;
    }
    if (!this.periodId()) {
      this.error.set("Choisissez d'abord la période d'étude.");
      return;
    }
    this.newSession = {
      classId: this.classId(),
      teachingAssignmentId: '',
      // The room filter if any, else the class's default room.
      roomId: this.roomId() || this.defaultRoomOf(this.classId()),
      date: range.date,
      startTime: range.startTime,
      endTime: range.endTime,
      weekPattern: 'EVERY_WEEK',
    };
    this.newDay.set(range.date);
    this.newMode.set('weeks');
    this.loadNewAssignments(assignmentId);
    this.creatingSession.set(true);
  }

  /** The subjects of the class chosen in the pop-up; the one matching the teacher and subject filters is preselected. */
  /** The default room of a class ("" when it has none). */
  private defaultRoomOf(classId: string): string {
    return this.year.classes().find((c) => c.id === classId)?.defaultRoomId ?? '';
  }

  protected loadNewAssignments(preselect?: string): void {
    this.newAssignments.set([]);
    this.newSession.teachingAssignmentId = '';
    if (!this.newSession.classId) {
      return;
    }
    // Another class chosen in the pop-up: its default room, unless a room was already picked.
    this.newSession.roomId ||= this.defaultRoomOf(this.newSession.classId);
    this.api.get<ClassAssignment[]>('/pedagogie/assignments', { schoolClassId: this.newSession.classId }).subscribe({
      next: (list) => {
        this.newAssignments.set(list);
        const subject = this.subjects().find((s) => s.code === this.subjectCode());
        const fit = list.filter(
          (a) => (!this.teacherId() || a.teacherId === this.teacherId()) && (!subject || a.subjectId === subject.id),
        );
        if (preselect && list.some((a) => a.id === preselect)) {
          this.newSession.teachingAssignmentId = preselect;
        } else if (fit.length === 1 && (this.teacherId() || subject)) {
          this.newSession.teachingAssignmentId = fit[0].id;
        }
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  /** Adds the drawn session as a weekly slot of the class's draft for the semester (created first if needed). */
  protected createSession(shareWeeks = false): void {
    const n = this.newSession;
    if (!this.headerValid()) {
      this.error.set("Complétez le nom et les dates de l'emploi du temps.");
      return;
    }
    const slot = {
      teachingAssignmentId: n.teachingAssignmentId,
      roomId: n.roomId || null,
      dayOfWeek: dayOfWeek(n.date),
      startTime: n.startTime,
      endTime: n.endTime,
      weekPattern: 'EVERY_WEEK',
      // In the week template: no weeks yet, « Dupliquer l'emploi du temps » gives them to every session at once.
      weeks: this.newMode() === 'once' ? [this.newDayWeek() ?? 0] : [],
      shareWeeks,
    };
    this.draftOf(n.classId)
      .pipe(switchMap((draft) => this.api.post(`/emploidutemps/timetables/${draft.id}/slots`, slot)))
      .subscribe({
        next: () => {
          this.creatingSession.set(false);
          this.done(
            n.date && this.newMode() === 'once'
              ? 'Séance ajoutée au brouillon pour ce jour seulement. Publiez pour la rendre visible.'
              : 'Séance ajoutée à la semaine type. Quand la semaine est complète, dupliquez l’emploi du temps.',
          );
          if (this.classId() !== n.classId) {
            this.chooseClass(n.classId);
          } else {
            this.loadTimetables();
          }
        },
        error: (e) => void this.onSlotError(e, shareWeeks),
      });
  }

  /** A time the class already has: the two sessions may alternate, one week out of two (A / B). */
  private async onSlotError(e: unknown, alreadyShared: boolean): Promise<void> {
    const code = (e as { error?: { code?: string } })?.error?.code;
    if (code === 'slot.conflict' && !alreadyShared && this.newMode() === 'weeks' && (await this.askAlternate())) {
      this.createSession(true);
      return;
    }
    this.error.set(errorMessage(e));
  }

  // ---- Dupliquer l'emploi du temps: the week template spread over 7 or 14 weeks ----
  protected readonly spreadOpen = signal(false);
  /** P1 alone (7 weeks) or the whole semester (14 weeks). */
  protected readonly spreadScope = signal<'P1' | 'ALL'>('ALL');
  /** Rhythms changed in the window, by assignment. */
  protected readonly spreadChoices = signal<Record<string, Rhythm>>({});
  protected readonly rhythms = RHYTHM;
  protected readonly rhythmKeys = Object.keys(RHYTHM) as Rhythm[];
  protected readonly hoursText = hoursText;
  protected readonly spreadWeeks = computed(() =>
    this.newWeeks().filter((w) => w.inCalendar && (this.spreadScope() === 'ALL' || w.part === 'P1')),
  );
  protected readonly spreadLines = computed(() => {
    const draft = this.draft();
    if (!draft) {
      return [];
    }
    const planned = Object.fromEntries(this.volumes().map((v) => [v.teachingAssignmentId, v.plannedHours]));
    return spreadDraft(draft.slots, this.assignments(), planned, this.spreadWeeks(), this.spreadChoices());
  });

  /** The rhythm and week (A / B) each subject of the draft will get, shown on its card. */
  protected readonly spreadOf = computed(() => new Map(this.spreadLines().map((l) => [l.assignmentId, l])));

  /** Duplicates at once from the panel: P1 alone (7 weeks) or the whole semester (14 weeks). */
  protected spreadOver(scope: 'P1' | 'ALL'): void {
    this.spreadScope.set(scope);
    this.spread();
  }

  protected openSpread(): void {
    this.spreadOpen.set(true);
  }

  protected chooseRhythm(assignmentId: string, rhythm: Rhythm): void {
    this.spreadChoices.update((all) => ({ ...all, [assignmentId]: rhythm }));
  }

  /** Gives every session of the draft its weeks, then the calendar shows the spread draft. */
  protected spread(): void {
    const draft = this.draft();
    if (!draft) {
      return;
    }
    const weeksOfAssignment = new Map(this.spreadLines().map((l) => [l.assignmentId, l.weeks]));
    const weeks = Object.fromEntries(
      draft.slots.map((s) => [s.id, weeksOfAssignment.get(s.teachingAssignmentId) ?? []]),
    );
    this.api.put(`/emploidutemps/timetables/${draft.id}/slot-weeks`, { weeks }).subscribe({
      next: () => {
        this.spreadOpen.set(false);
        this.done(`Emploi du temps dupliqué sur ${this.spreadWeeks().length} semaines. Vérifiez-le, puis publiez-le.`);
        this.loadTimetables();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  /** The class's draft for the chosen semester, created with the name and calendar of the form when missing. */
  private draftOf(classId: string): Observable<Timetable> {
    return this.api.get<Timetable[]>('/emploidutemps/timetables', { schoolClassId: classId }).pipe(
      map((list) => list.find((t) => t.status === 'DRAFT' && t.academicPeriodId === this.periodId())),
      switchMap((found) =>
        found
          ? of(found)
          : this.api.post<Timetable>('/emploidutemps/timetables', {
              schoolClassId: classId,
              academicPeriodId: this.periodId(),
              name: this.name().trim(),
              validFrom: this.validFrom(),
              validTo: this.validTo(),
            }),
      ),
    );
  }

  // ---- Versions ----

  protected createTimetable(): void {
    const body = { schoolClassId: this.classId(), academicPeriodId: this.newPeriodId };
    this.api.post('/emploidutemps/timetables', body).subscribe({
      next: () => {
        this.creatingVersion.set(false);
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
      next: () => {
        this.selectedSlot.set(null);
        this.loadTimetables();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected periodCode(timetable: Timetable): string {
    return this.periods().find((p) => p.id === timetable.academicPeriodId)?.code ?? '—';
  }

  protected openSlots(timetable: Timetable): void {
    this.currentId.set(timetable.id);
    this.slotFilters.set({});
    this.slotsOpen.set(true);
  }

  protected openPublish(timetable: Timetable): void {
    this.currentId.set(timetable.id);
    this.publishOpen.set(true);
  }

  /** Publishes the clicked draft session on its own (the rest of the draft stays a draft). */
  protected publishSlot(): void {
    const sel = this.selectedSlot();
    const draft = this.draft();
    if (!sel || !draft) {
      return;
    }
    this.api
      .post<{ sessions: number }>(`/emploidutemps/timetables/${draft.id}/slots/${sel.slot.id}/publish`, {})
      .subscribe({
        next: (r) => {
          this.publishSlotOpen.set(false);
          this.selectedSlot.set(null);
          this.done(`Séance publiée : ${r.sessions} date(s) créée(s), visibles par les apprenants et les enseignants.`);
          this.loadSessions();
        },
        error: (e) => {
          this.publishSlotOpen.set(false);
          this.error.set(errorMessage(e));
        },
      });
  }

  /** The two halves of the timetable's semester (P1 and P2), with their week numbers and dates. */
  protected partsOf(timetable: Timetable): PeriodPart[] {
    return this.year.year()?.periods?.find((p) => p.id === timetable.academicPeriodId)?.parts ?? [];
  }

  /**
   * Publishes a draft over its calendar: each session is created on the weeks chosen when it was drawn (all of them,
   * some, or one day only); days off are skipped.
   */
  protected publish(timetable: Timetable): void {
    // The whole semester: each session keeps to the weeks chosen when it was drawn.
    const body = { part: null };
    this.api.post(`/emploidutemps/timetables/${timetable.id}/publish`, body).subscribe({
      next: () => {
        this.publishOpen.set(false);
        this.done('Emploi du temps publié : les séances sont créées et visibles par les apprenants.');
        this.loadTimetables();
        this.loadSessions();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected cancel(session: Session): void {
    if (!window.confirm(`Annuler la séance de ${session.subjectName} ? Les apprenants seront prévenus.`)) {
      return;
    }
    this.api.post(`/emploidutemps/sessions/${session.id}/cancel`, { reason: 'Annulée par la scolarité' }).subscribe({
      next: () => {
        this.selected.set(null);
        this.loadSessions();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private done(message: string): void {
    this.error.set(null);
    this.notice.set(message);
    this.loadVolumes();
  }

  /** The hours planned and scheduled of the chosen class's subjects (for the cards). */
  private loadVolumes(): void {
    const classId = this.classId();
    if (!this.classMode || !classId) {
      return;
    }
    this.api.get<HourVolume[]>('/emploidutemps/hour-volumes', { schoolClassId: classId }).subscribe({
      next: (list) => this.volumes.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private load<T>(url: string, into: { set(value: T): void }): void {
    this.api.get<T>(url).subscribe({
      next: (value) => into.set(value),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadTimetables(then?: () => void): void {
    const classId = this.classId();
    if (!classId) {
      return;
    }
    this.api.get<Timetable[]>('/emploidutemps/timetables', { schoolClassId: classId }).subscribe({
      next: (list) => {
        this.timetables.set(list);
        then?.();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  /**
   * Sessions of the shown days: of the class, else of the teacher, else of the whole establishment (then narrowed
   * by level, subject or room). Nothing is loaded while no filter is chosen.
   */
  private loadSessions(): void {
    if (!this.range || !this.filtering()) {
      this.sessions.set([]);
      return;
    }
    const who = this.classId()
      ? { schoolClassId: this.classId() }
      : this.teacherId()
        ? { teacherId: this.teacherId() }
        : {};
    this.api.get<Session[]>('/emploidutemps/sessions', { ...who, from: this.range.from, to: this.range.to }).subscribe({
      next: (list) => this.sessions.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  /** A version of the timetable: its slots, and published or taken back to draft. */
  protected versionActions(t: Timetable): (RowAction | null)[] {
    const ref = { type: 'Timetable', id: t.id, what: `la version « ${t.name} »` };
    const done = () => this.loadTimetables(() => this.loadSessions());
    const draft = t.status === 'DRAFT';
    return [
      {
        kind: draft && this.canEdit ? 'edit' : 'view',
        label: draft && this.canEdit ? 'Modifier les créneaux' : 'Voir les créneaux',
        run: () => this.openSlots(t),
      },
      t.status === 'PUBLISHED'
        ? this.act.state(ref, 'unpublish', 'UNPUBLISH', done, {
            confirm: `Dépublier ${ref.what} ? Ses séances à venir sont retirées ; les séances passées ou annulées restent.`,
          })
        : this.canEdit
          ? {
              kind: 'publish',
              run: () => this.openPublish(t),
              off: !draft ? 'version archivée' : t.slots.length === 0 ? 'aucun créneau' : null,
            }
          : null,
      // The super admin deletes any version with all its sessions; the others only a draft that never ran.
      this.isSuperAdmin
        ? { kind: 'delete', label: 'Supprimer avec ses séances', run: () => void this.deleteEverything(t, done) }
        : this.act.remove(ref, done, draft ? null : 'dépubliez-la d’abord'),
    ];
  }

  protected readonly isSuperAdmin = !!this.session.me()?.administrative;

  /** Super admin: deletes the version whatever its state, with every session it produced, past ones too. */
  private async deleteEverything(t: Timetable, done: () => void): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Supprimer l’emploi du temps et ses séances',
      message: deleteEverythingMessage(t.name),
      confirmLabel: 'Supprimer définitivement',
      danger: true,
    });
    if (!ok) {
      return;
    }
    this.api.post<{ sessions: number }>(`/emploidutemps/timetables/${t.id}/delete-everything`, {}).subscribe({
      next: (r) => {
        this.act.say(`Emploi du temps « ${t.name} » supprimé avec ${r.sessions} séance${r.sessions > 1 ? 's' : ''}.`);
        done();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
