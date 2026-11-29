import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AcademicYear, ApiService, SchoolClass, SessionService, errorMessage } from '@edu/core';
import {
  RowAction,
  RowActionsComponent,
  RecordActionsDirective,
  RecordViewsComponent,
  RecordCard,
  RecordTreeLevel,
  ComboboxComponent,
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  ModalComponent,
  applyFilters,
  optionsOf,
  EmptyStateComponent,
} from '@edu/ui';
import {
  Cycle,
  Diploma,
  Program,
  RHYTHM,
  Specialization,
  ROOM_TYPE,
  Room,
  StudyLevel,
  NewPeriod,
  YEAR_STATUS,
  defaultSemesters,
  nextYear,
  nextYearCode,
} from './settings.model';
import { RecordActions, RecordRef } from '../../shared/record-actions.service';
import { AdminHeadComponent } from '../../shared/admin-head.component';
import { CurrentYearService } from '../../core/current-year.service';

export type Tab = 'years' | 'cycles' | 'diplomas' | 'programs' | 'specializations' | 'levels' | 'classes' | 'rooms';
/** The pop-up open on the page, if any. Diploma, program, specialization and level pop-ups create or edit. */
type Dialog = 'year' | 'room' | 'cycle' | 'diploma' | 'program' | 'specialization' | 'level' | 'class';

/** Each list of the page is a menu entry of its own (route data `only`). */
const OWN_SCREENS: Partial<Record<Tab, string>> = {
  years: 'Années universitaires',
  cycles: 'Cycles',
  rooms: 'Salles',
  diplomas: 'Diplômes',
  programs: 'Filières',
  specializations: 'Spécialités',
  levels: "Niveaux d'études",
  classes: 'Classes',
};
const ACTIVE = { true: 'Actif', false: 'Inactif' };
const YES_NO = { true: 'Oui', false: 'Non' };

/**
 * Paramétrage: academic years and semesters, cycles, programmes, levels, classes and rooms, one tab each. Every
 * tab has a filterable table and its "Nouveau…" button; forms open in pop-ups.
 */
@Component({
  selector: 'edu-settings-page',
  imports: [
    RowActionsComponent,
    AdminHeadComponent,
    EmptyStateComponent,
    NgTemplateOutlet,
    RecordActionsDirective,
    RecordViewsComponent,
    ComboboxComponent,
    DatePipe,
    FormsModule,
    IconComponent,
    ModalComponent,
    FilterBarComponent,
  ],
  templateUrl: './settings.page.html',
})
export class SettingsPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  private readonly currentYear = inject(CurrentYearService);

  protected readonly rhythms = RHYTHM;
  protected readonly roomTypes = ROOM_TYPE;
  protected readonly yearStatus = YEAR_STATUS;
  /** The one list shown when the page is opened from its own menu entry (Diplômes, Filières...). */
  protected readonly only: Tab | undefined = inject(ActivatedRoute).snapshot.data['only'];
  protected readonly title = (this.only && OWN_SCREENS[this.only]) ?? 'Paramétrage';
  protected readonly tab = signal<Tab>(this.only ?? 'years');
  protected readonly dialog = signal<Dialog | null>(null);
  /** The filters typed in each tab. */
  protected readonly filters = signal<Record<Tab, FilterValues>>({
    years: {},
    cycles: {},
    diplomas: {},
    programs: {},
    specializations: {},
    levels: {},
    classes: {},
    rooms: {},
  });
  protected readonly years = signal<AcademicYear[]>([]);
  protected readonly cycles = signal<Cycle[]>([]);
  protected readonly diplomas = signal<Diploma[]>([]);
  protected readonly programs = signal<Program[]>([]);
  protected readonly specializations = signal<Specialization[]>([]);
  protected readonly levels = signal<StudyLevel[]>([]);
  protected readonly classes = signal<SchoolClass[]>([]);
  protected readonly rooms = signal<Room[]>([]);
  protected readonly classYearId = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly fields = computed<Record<Tab, FilterField[]>>(() => ({
    years: [
      { key: 'code', label: 'Année' },
      {
        key: 'status',
        label: 'Statut',
        type: 'select',
        options: Object.entries(YEAR_STATUS).map(([value, s]) => ({ value, label: s.label })),
      },
      { key: 'current', label: 'Année en cours', type: 'select', options: optionsOf(YES_NO) },
      { key: 'startDate', label: 'Début', type: 'date' },
      { key: 'endDate', label: 'Fin', type: 'date' },
    ],
    cycles: [
      { key: 'code', label: 'Code' },
      { key: 'name', label: 'Nom' },
      { key: 'durationYears', label: 'Durée (années)' },
      { key: 'active', label: 'État', type: 'select', options: optionsOf(ACTIVE) },
    ],
    diplomas: [
      { key: 'code', label: 'Code diplôme' },
      { key: 'name', label: 'Diplôme' },
      { key: 'active', label: 'État', type: 'select', options: optionsOf(ACTIVE) },
    ],
    programs: [
      { key: 'code', label: 'Code filière' },
      { key: 'name', label: 'Filière' },
      {
        key: 'diplomaId',
        label: 'Diplôme',
        type: 'select',
        options: this.diplomas().map((d) => ({ value: d.id, label: d.name })),
      },
    ],
    specializations: [
      { key: 'code', label: 'Code spécialité' },
      { key: 'name', label: 'Spécialité' },
      {
        key: 'programId',
        label: 'Filière',
        type: 'select',
        options: this.programs().map((p) => ({ value: p.id, label: p.name.fr ?? p.code })),
      },
      { key: 'active', label: 'État', type: 'select', options: optionsOf(ACTIVE) },
    ],
    levels: [
      { key: 'code', label: 'Code' },
      { key: 'name', label: 'Nom' },
      { key: 'yearOfStudy', label: 'Ordre' },
      { key: 'rhythm', label: 'Rythme', type: 'select', options: optionsOf(RHYTHM) },
      {
        key: 'programId',
        label: 'Filière',
        type: 'select',
        options: this.programs().map((p) => ({ value: p.id, label: p.code })),
      },
      {
        key: 'cycleId',
        label: 'Cycle',
        type: 'select',
        options: this.cycles().map((c) => ({ value: c.id, label: c.code })),
      },
      {
        key: 'specializationId',
        label: 'Spécialité',
        type: 'select',
        options: this.specializations().map((s) => ({ value: s.id, label: s.name.fr ?? s.code })),
      },
    ],
    classes: [
      { key: 'code', label: 'Classe' },
      { key: 'name', label: 'Nom' },
      {
        key: 'diplomaId',
        label: 'Diplôme',
        type: 'select',
        options: this.diplomas().map((d) => ({ value: d.id, label: d.name })),
      },
      {
        key: 'programId',
        label: 'Filière',
        type: 'select',
        options: this.programs().map((p) => ({ value: p.id, label: p.name.fr ?? p.code })),
      },
      {
        key: 'specializationId',
        label: 'Spécialité',
        type: 'select',
        options: this.specializations().map((s) => ({ value: s.id, label: s.name.fr ?? s.code })),
      },
      {
        key: 'studyLevelId',
        label: 'Niveau',
        type: 'select',
        options: this.levels().map((l) => ({ value: l.id, label: l.name.fr ?? l.code })),
      },
      {
        key: 'yearOfStudy',
        label: 'Année',
        type: 'select',
        options: [1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: n === 1 ? '1ère année' : `${n}ème année` })),
      },
      {
        key: 'headTeacherId',
        label: 'Enseignant principal',
        type: 'select',
        options: this.teachers().map((t) => ({ value: t.id, label: t.name })),
      },
      { key: 'subjects', label: 'Matière' },
      { key: 'capacity', label: 'Capacité' },
      { key: 'state', label: 'État', type: 'select', options: optionsOf({ true: 'Activé', false: 'Désactivé' }) },
    ],
    rooms: [
      { key: 'code', label: 'Code' },
      { key: 'name', label: 'Nom' },
      { key: 'roomType', label: 'Type', type: 'select', options: optionsOf(ROOM_TYPE) },
      { key: 'capacity', label: 'Places' },
      { key: 'floor', label: 'Étage' },
      { key: 'equipment', label: 'Équipement' },
      { key: 'active', label: 'État', type: 'select', options: optionsOf(ACTIVE) },
    ],
  }));
  protected readonly shownYears = computed(() => this.filtered('years', this.years()));
  protected readonly shownCycles = computed(() => this.filtered('cycles', this.cycles()));
  /** The navigator: diplomas, their programs, the specialities of each, and their levels. */
  protected readonly tree = computed<RecordTreeLevel[]>(() => [
    { label: 'Diplômes', nodes: this.diplomas().map((d) => ({ id: d.id, title: d.name, subtitle: d.code })) },
    {
      label: 'Filières',
      nodes: this.programs().map((p) => ({
        id: p.id,
        parentId: p.diplomaId,
        title: p.name.fr ?? p.code,
        subtitle: p.code,
      })),
    },
    {
      label: 'Spécialités',
      nodes: [
        ...this.specializations().map((s) => ({
          id: s.id,
          parentId: s.programId,
          title: s.name.fr ?? s.code,
          subtitle: s.code,
        })),
        ...this.programs()
          .filter((p) => this.levels().some((l) => l.programId === p.id && !l.specializationId))
          .map((p) => ({ id: `none-${p.id}`, parentId: p.id, title: 'Sans spécialité', subtitle: 'Tronc commun' })),
      ],
    },
    {
      label: 'Niveaux',
      nodes: this.levels().map((l) => ({
        id: l.id,
        parentId: l.specializationId ?? `none-${l.programId}`,
        title: l.name.fr ?? l.code,
        subtitle: l.code,
      })),
    },
  ]);
  protected readonly cycleTree = computed<RecordTreeLevel[]>(() => [
    { label: 'Cycles', nodes: this.cycles().map((c) => ({ id: c.id, title: c.name.fr ?? c.code, subtitle: c.code })) },
    {
      label: 'Niveaux rattachés',
      nodes: this.levels().map((l) => ({
        id: l.id,
        parentId: l.cycleId,
        title: l.name.fr ?? l.code,
        subtitle: l.code,
      })),
    },
  ]);
  protected readonly cycleCard = (c: ReturnType<typeof this.shownCycles>[number]): RecordCard => ({
    title: c.name.fr ?? c.code,
    subtitle: c.code,
  });
  protected readonly shownDiplomas = computed(() => this.filtered('diplomas', this.diplomas()));
  protected readonly diplomaCard = (d: ReturnType<typeof this.shownDiplomas>[number]): RecordCard => ({
    title: d.name,
    subtitle: d.code,
  });
  protected readonly shownPrograms = computed(() => this.filtered('programs', this.programs()));
  protected readonly programCard = (p: ReturnType<typeof this.shownPrograms>[number]): RecordCard => ({
    title: p.name.fr ?? p.code,
    subtitle: p.code,
    group: p.diplomaTitle,
  });
  protected readonly shownSpecializations = computed(() => this.filtered('specializations', this.specializations()));
  protected readonly specializationCard = (s: ReturnType<typeof this.shownSpecializations>[number]): RecordCard => ({
    title: s.name.fr ?? s.code,
    subtitle: s.code,
    group: this.programById()[s.programId]?.name?.fr,
    status: s.active ? { label: 'Active', tone: 'success' } : { label: 'Inactive', tone: '' },
  });
  protected readonly shownLevels = computed(() => this.filtered('levels', this.levels()));
  protected readonly levelCard = (l: ReturnType<typeof this.shownLevels>[number]): RecordCard => ({
    title: l.name.fr ?? l.code,
    subtitle: l.code,
  });
  /** Teachers (for the head teacher) and the subjects taught in each class of the chosen year. */
  protected readonly teachers = signal<{ id: string; name: string }[]>([]);
  private readonly classSubjects = signal<Record<string, string>>({});
  /** Students enrolled in each class of the chosen year. */
  private readonly classSize = signal<Record<string, number>>({});
  /** Each class with its level's path (filière, spécialité, diplôme) and its number of students. */
  protected readonly classRows = computed(() => {
    const levels = new Map(this.levels().map((l) => [l.id, l]));
    return this.classes().map((c) => {
      const level = levels.get(c.studyLevelId);
      const program = level ? this.programById()[level.programId] : undefined;
      return {
        ...c,
        level: level?.name.fr ?? level?.code ?? '—',
        programId: level?.programId ?? '',
        program: program?.name.fr ?? '',
        specializationId: level?.specializationId ?? '',
        diplomaId: program?.diplomaId ?? '',
        diploma: program?.diplomaTitle ?? '',
        students: this.classSize()[c.id] ?? 0,
        yearOfStudy: level ? String(level.yearOfStudy) : '',
        subjects: this.classSubjects()[c.id] ?? '',
        state: String(c.active ?? true),
      };
    });
  });
  protected readonly shownClasses = computed(() => this.filtered('classes', this.classRows()));
  protected readonly classCard = (c: ReturnType<typeof this.shownClasses>[number]): RecordCard => ({
    title: c.code,
    subtitle: c.name ?? c.level,
    link: ['/classes', c.id],
    measure: {
      max: c.capacity ?? undefined,
      value: Number(c.students ?? 0),
      text: c.capacity ? `${c.students ?? 0} / ${c.capacity} étudiants` : `${c.students ?? 0} étudiants`,
    },
    status: (c.active ?? true) ? { label: 'Ouverte', tone: 'success' } : { label: 'Fermée', tone: '' },
    facts: [
      ['Niveau', c.level],
      ['Filière', c.program],
      ['Diplôme', c.diploma],
      ['Spécialité', this.specializationName()[c.specializationId]],
      ['Année du cycle', c.yearOfStudy],
      ['Matières', c.subjects],
    ],
  });
  protected readonly shownRooms = computed(() => this.filtered('rooms', this.rooms()));

  /** Program and cycle codes by id, to show them on each level. */
  protected readonly programCode = computed(() => Object.fromEntries(this.programs().map((p) => [p.id, p.code])));
  protected readonly cycleCode = computed(() => Object.fromEntries(this.cycles().map((c) => [c.id, c.code])));
  protected readonly programById = computed(() => Object.fromEntries(this.programs().map((p) => [p.id, p])));
  protected readonly specializationName = computed(() =>
    Object.fromEntries(this.specializations().map((s) => [s.id, s.name.fr])),
  );
  /** The spécialités of the filière chosen in the level form. */
  protected readonly levelSpecializations = computed(() =>
    this.specializations().filter((s) => s.programId === this.levelProgramId()),
  );
  protected readonly levelProgramId = signal('');
  /** The row edited in the open pop-up, null when it creates one. */
  protected readonly editId = signal<string | null>(null);

  protected newYear = { code: '', startDate: '', endDate: '', periods: [] as NewPeriod[] };
  protected readonly roomTypeKeys = Object.keys(ROOM_TYPE);
  protected roomForm = emptyRoom();
  protected newCycle = { code: '', name: '', durationYears: 3 as number | null };
  protected diplomaForm = { code: '', name: '' };
  protected programForm = { code: '', name: '', diplomaId: '' };
  protected specializationForm = { code: '', name: '', programId: '', active: true };
  protected levelForm = emptyLevel();
  protected newClass = { code: '', name: '', capacity: 30, studyLevelId: '' };

  constructor() {
    if (this.only === 'classes' && this.session.can('Teacher', 'READ')) {
      this.api
        .get<{ id: string; person: { firstName: string | null; lastName: string | null } }[]>('/pedagogie/teachers')
        .subscribe((list) =>
          this.teachers.set(
            list.map((t) => ({
              id: t.id,
              name: `${(t.person.lastName ?? '').toUpperCase()} ${t.person.firstName ?? ''}`,
            })),
          ),
        );
    }
    this.loadYears();
    // The classes tab shows the year chosen in the top bar, and follows it.
    this.currentYear.load();
    effect(() => {
      const id = this.currentYear.year()?.id;
      if (id) {
        untracked(() => this.selectClassYear(id));
      }
    });
    this.loadStructure();
    this.loadRooms();
  }

  protected setFilters(tab: Tab, values: FilterValues): void {
    this.filters.update((all) => ({ ...all, [tab]: values }));
  }

  /** The pop-up's open state, for [open] / (openChange) of <edu-modal>. */
  protected isOpen(dialog: Dialog): boolean {
    return this.dialog() === dialog;
  }

  protected closeDialog(open: boolean): void {
    if (!open) {
      this.dialog.set(null);
    }
  }

  protected openYearForm(y?: AcademicYear): void {
    this.newYear = {
      code: y?.code ?? '',
      startDate: y?.startDate ?? '',
      endDate: y?.endDate ?? '',
      periods: (y?.periods ?? []).map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name.fr ?? p.code,
        startDate: p.startDate,
        endDate: p.endDate,
      })),
    };
    this.openForm('year', y?.id);
  }

  /** A new year prepared from this one: the same dates and semesters a year later. */
  private duplicateYear(y: AcademicYear): void {
    this.openYearForm({ ...y, code: nextYearCode(y.code) });
    const n = this.newYear;
    n.startDate = nextYear(n.startDate);
    n.endDate = nextYear(n.endDate);
    n.periods = n.periods.map((p) => ({
      ...p,
      id: undefined,
      startDate: nextYear(p.startDate),
      endDate: nextYear(p.endDate),
    }));
    this.editId.set(null);
  }

  /** A new year gets its two semesters from its dates. */
  protected suggestPeriods(): void {
    if (!this.editId()) {
      this.newYear.periods = defaultSemesters(this.newYear.startDate, this.newYear.endDate) ?? this.newYear.periods;
    }
  }

  protected addPeriod(): void {
    const n = this.newYear.periods.length + 1;
    this.newYear.periods.push({ code: `S${n}`, name: `Semestre ${n}`, startDate: '', endDate: '' });
  }

  protected saveYear(): void {
    const { code, startDate, endDate, periods } = this.newYear;
    if (periods.some((p) => !p.code || !p.name || !p.startDate || !p.endDate)) {
      this.act.say('Chaque semestre a besoin d’un code, d’un nom et de ses deux dates.', true);
      return;
    }
    const body = {
      code: code.trim(),
      startDate,
      endDate,
      periods: periods.map((p) => ({ code: p.code, name: p.name, startDate: p.startDate, endDate: p.endDate })),
    };
    this.save('academic-years', body, 'Année');
  }

  protected openCycle(c?: Cycle): void {
    this.newCycle = { code: c?.code ?? '', name: c?.name.fr ?? '', durationYears: c ? c.durationYears : 3 };
    this.openForm('cycle', c?.id);
  }

  protected saveCycle(): void {
    this.save('cycles', this.newCycle, 'Cycle');
  }

  protected openRoom(r?: Room): void {
    this.roomForm = r
      ? {
          code: r.code,
          name: r.name ?? '',
          capacity: r.capacity,
          roomType: r.roomType,
          floor: r.floor,
          equipment: r.equipment ?? '',
          active: r.active,
        }
      : emptyRoom();
    this.openForm('room', r?.id);
  }

  protected saveRoom(): void {
    const f = this.roomForm;
    this.save('rooms', { ...f, name: f.name || null, equipment: f.equipment || null }, 'Salle');
  }

  protected openDiploma(d?: Diploma): void {
    this.diplomaForm = { code: d?.code ?? '', name: d?.name ?? '' };
    this.openForm('diploma', d?.id);
  }

  protected openProgram(p?: Program): void {
    this.programForm = { code: p?.code ?? '', name: p?.name.fr ?? '', diplomaId: p?.diplomaId ?? '' };
    this.openForm('program', p?.id);
  }

  protected openSpecialization(s?: Specialization): void {
    this.specializationForm = {
      code: s?.code ?? '',
      name: s?.name.fr ?? '',
      programId: s?.programId ?? '',
      active: s?.active ?? true,
    };
    this.openForm('specialization', s?.id);
  }

  protected openLevel(l?: StudyLevel): void {
    this.levelForm = l
      ? {
          code: l.code,
          name: l.name.fr ?? '',
          yearOfStudy: l.yearOfStudy,
          rhythm: l.rhythm,
          programId: l.programId,
          cycleId: l.cycleId,
          specializationId: l.specializationId ?? '',
        }
      : emptyLevel();
    this.levelProgramId.set(this.levelForm.programId);
    this.openForm('level', l?.id);
  }

  protected setLevelProgram(programId: string): void {
    this.levelForm.programId = programId;
    this.levelForm.specializationId = '';
    this.levelProgramId.set(programId);
  }

  protected saveDiploma(): void {
    this.save('diplomas', this.diplomaForm, 'Diplôme');
  }

  protected saveProgram(): void {
    this.save('programs', { ...this.programForm, diplomaId: this.programForm.diplomaId || null }, 'Filière');
  }

  protected saveSpecialization(): void {
    this.save('specializations', this.specializationForm, 'Spécialité');
  }

  protected saveLevel(): void {
    this.save(
      'study-levels',
      { ...this.levelForm, specializationId: this.levelForm.specializationId || null },
      'Niveau',
    );
  }

  private openForm(dialog: Dialog, id?: string): void {
    this.editId.set(id ?? null);
    this.dialog.set(dialog);
  }

  /** Creates (POST) or saves (PUT) the row of the open pop-up, then reloads the lists. */
  private save(path: string, body: object, what: string): void {
    const id = this.editId();
    const request = id ? this.api.put(`/parametrage/${path}/${id}`, body) : this.api.post(`/parametrage/${path}`, body);
    request.subscribe({
      next: () => {
        this.dialog.set(null);
        this.done(`${what} : enregistré.`);
        this.reloadAll();
      },
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  protected selectClassYear(yearId: string): void {
    this.classYearId.set(yearId);
    this.loadClasses();
  }

  protected createClass(): void {
    const body = { ...this.newClass, academicYearId: this.classYearId() };
    this.api.post('/parametrage/school-classes', body).subscribe({
      next: () => {
        this.newClass = { code: '', name: '', capacity: 30, studyLevelId: '' };
        this.dialog.set(null);
        this.done('Classe créée.');
        this.loadClasses();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private filtered<T>(tab: Tab, rows: T[]): T[] {
    return applyFilters(rows, this.fields()[tab], this.filters()[tab]);
  }

  private done(message: string): void {
    this.error.set(null);
    this.notice.set(message);
  }

  private loadYears(): void {
    this.api.get<AcademicYear[]>('/parametrage/academic-years').subscribe({
      next: (years) => this.years.set(years),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadRooms(): void {
    this.api.get<Room[]>('/parametrage/rooms').subscribe({
      next: (list) => this.rooms.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private reloadAll(): void {
    this.loadYears();
    this.currentYear.reload();
    this.loadStructure();
    this.loadRooms();
    if (this.classYearId()) {
      this.loadClasses();
    }
  }

  private loadStructure(): void {
    this.api.get<Cycle[]>('/parametrage/cycles').subscribe({
      next: (list) => this.cycles.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<Diploma[]>('/parametrage/diplomas').subscribe({
      next: (list) => this.diplomas.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<Specialization[]>('/parametrage/specializations').subscribe({
      next: (list) => this.specializations.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<Program[]>('/parametrage/programs').subscribe({
      next: (list) => this.programs.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<StudyLevel[]>('/parametrage/study-levels').subscribe({
      next: (list) => this.levels.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadClasses(): void {
    this.api.get<SchoolClass[]>('/parametrage/school-classes', { academicYearId: this.classYearId() }).subscribe({
      next: (list) => this.classes.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
    if (this.only === 'classes' && this.session.can('TeachingAssignment', 'READ')) {
      this.api
        .get<{ schoolClassId: string; subjectName: { fr: string | null } }[]>('/pedagogie/assignments', {
          academicYearId: this.classYearId(),
        })
        .subscribe((list) => {
          const names: Record<string, string> = {};
          list.forEach((a) => (names[a.schoolClassId] = `${names[a.schoolClassId] ?? ''} ${a.subjectName.fr ?? ''}`));
          this.classSubjects.set(names);
        });
    }
    if (this.only === 'classes' && this.session.can('Enrollment', 'READ')) {
      this.api
        .get<{ schoolClassId: string | null; status: string }[]>('/scolarite/enrollments', {
          academicYearId: this.classYearId(),
        })
        .subscribe((list) => {
          const sizes: Record<string, number> = {};
          list
            .filter((e) => e.schoolClassId && e.status !== 'CANCELLED' && e.status !== 'TRANSFERRED_OUT')
            .forEach((e) => (sizes[e.schoolClassId as string] = (sizes[e.schoolClassId as string] ?? 0) + 1));
          this.classSize.set(sizes);
        });
    }
  }

  /** The choices a form offers: the active ones, and the one already chosen. */
  protected usable<T extends { id: string; active?: boolean }>(list: T[], chosen: string): T[] {
    return list.filter((x) => (x.active ?? true) || x.id === chosen);
  }

  protected readonly filtering = computed(() => Object.values(this.filters()[this.tab()]).some((v) => !!v));
  protected readonly yearFigures = computed(() => [
    { key: '', label: 'Toutes', value: this.years().length },
    { key: 'OPEN', label: 'Ouvertes', value: this.years().filter((y) => y.status === 'OPEN').length },
    { key: 'PLANNED', label: 'Préparées', value: this.years().filter((y) => y.status === 'PLANNED').length },
    { key: 'CLOSED', label: 'Clôturées', value: this.years().filter((y) => y.status === 'CLOSED').length },
  ]);
  protected readonly roomFigures = computed(() => [
    { key: '', label: 'Toutes', value: this.rooms().length },
    ...Object.entries(ROOM_TYPE)
      .map(([key, label]) => ({ key, label, value: this.rooms().filter((r) => r.roomType === key).length }))
      .filter((f) => f.value > 0),
  ]);
  protected readonly roomGroups = computed(() =>
    Object.entries(ROOM_TYPE)
      .map(([type, label]) => ({ label, rooms: this.shownRooms().filter((r) => r.roomType === type) }))
      .filter((g) => g.rooms.length > 0),
  );

  protected daysOf(p: { startDate: string; endDate: string }): number {
    return Math.max(1, (Date.parse(p.endDate) - Date.parse(p.startDate)) / 86_400_000);
  }

  /** Where today falls in the year, in percent; null outside it. */
  protected todayIn(y: AcademicYear): number | null {
    const [from, to] = [Date.parse(y.startDate), Date.parse(y.endDate)];
    const part = ((Date.now() - from) / (to - from)) * 100;
    return part > 0 && part < 100 ? part : null;
  }

  protected yearActions(y: AcademicYear): (RowAction | null)[] {
    const ref = { type: 'AcademicYear', id: y.id, what: `l’année « ${y.code} »` };
    const done = () => this.reloadAll();
    const closed = y.status === 'CLOSED';
    const current = y.current ? 'c’est l’année en cours' : null;
    return [
      {
        kind: 'view',
        label: 'Travailler dans cette année',
        run: () => {
          this.currentYear.choose(y.id);
          this.act.say(`Les écrans montrent maintenant l'année ${y.code}.`);
        },
        off: this.currentYear.year()?.id === y.id ? 'année déjà choisie' : null,
      },
      this.act.edit(ref, () => this.openYearForm(y)),
      this.act.call(ref, 'current', () => this.api.post(`/parametrage/academic-years/${y.id}/open`, {}), done, {
        confirm: `Faire de ${y.code} l'année en cours de l'établissement ?`,
        off: current ?? (closed ? 'rouvrez-la d’abord' : null),
      }),
      closed
        ? this.act.state(ref, 'open', 'REOPEN', done)
        : this.act.state(ref, 'close', 'CLOSE', done, { confirm: `Clôturer ${ref.what} ?`, off: current }),
      this.session.can('AcademicYear', 'CREATE')
        ? { kind: 'duplicate', label: "Préparer l'année suivante", run: () => this.duplicateYear(y) }
        : null,
      this.act.remove(ref, done, current),
    ];
  }

  protected roomActions(r: Room): (RowAction | null)[] {
    const ref = { type: 'Room', id: r.id, what: `la salle « ${r.code} »` };
    return this.usual(ref, r.active, () => this.openRoom(r));
  }

  protected cycleActions(c: Cycle): (RowAction | null)[] {
    return this.usual({ type: 'Cycle', id: c.id, what: `le cycle « ${c.code} »` }, c.active, () => this.openCycle(c));
  }

  protected diplomaActions(d: Diploma): (RowAction | null)[] {
    const ref = { type: 'Diploma', id: d.id, what: `le diplôme « ${d.code} »` };
    return this.usual(ref, d.active, () => this.openDiploma(d));
  }

  protected programActions(p: Program): (RowAction | null)[] {
    const ref = { type: 'Program', id: p.id, what: `la filière « ${p.code} »` };
    return this.usual(ref, p.active, () => this.openProgram(p));
  }

  protected specializationActions(s: Specialization): (RowAction | null)[] {
    const ref = { type: 'Specialization', id: s.id, what: `la spécialité « ${s.code} »` };
    return this.usual(ref, s.active, () => this.openSpecialization(s));
  }

  protected levelActions(l: StudyLevel): (RowAction | null)[] {
    const ref = { type: 'StudyLevel', id: l.id, what: `le niveau « ${l.code} »` };
    return this.usual(ref, l.active, () => this.openLevel(l));
  }

  protected classActions(c: SchoolClass): (RowAction | null)[] {
    const ref = { type: 'SchoolClass', id: c.id, what: `la classe « ${c.code} »` };
    const done = () => this.loadClasses();
    return [
      { kind: 'view', label: 'Ouvrir la classe', link: ['/classes', c.id] },
      this.session.can('SchoolClass', 'WRITE') ? { kind: 'edit', link: ['/classes', c.id] } : null,
      this.act.activation(ref, c.active ?? true, done),
      this.act.remove(ref, done),
    ];
  }

  private usual(ref: RecordRef, active: boolean, edit: () => void): (RowAction | null)[] {
    const done = () => this.reloadAll();
    return [this.act.edit(ref, edit), this.act.activation(ref, active, done), this.act.remove(ref, done)];
  }
}

function emptyRoom() {
  return {
    code: '',
    name: '',
    capacity: null as number | null,
    roomType: 'CLASSROOM',
    floor: null as number | null,
    equipment: '',
    active: true,
  };
}

function emptyLevel() {
  return { code: '', name: '', yearOfStudy: 1, rhythm: 'DAY', programId: '', cycleId: '', specializationId: '' };
}
