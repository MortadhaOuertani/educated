import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { ApiService, LocalizedText, SchoolClass, SessionService, errorMessage } from '@edu/core';
import { ComboboxComponent, ConfirmService, ModalComponent, toastSignal, UiColumns } from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import { AX_ICON, downloadCsv, pageWindow, plural, today, columnLayout } from '../../shared/ax-list';

type Filter = 'all' | 'open' | 'full' | 'closed';

/** GET /parametrage/study-levels and /programs: what the classes table needs of them. */
interface StudyLevel {
  id: string;
  code: string;
  name: LocalizedText;
  programId: string;
  active: boolean;
}

interface Program {
  id: string;
  code: string;
  name: LocalizedText;
  diplomaTitle: string | null;
  diplomaId: string | null;
}

/** One class with what the table shows: its level's path, its head teacher and its number of students. */
interface ClassRow extends SchoolClass {
  recordNumber?: number;
  level: string;
  programId: string;
  program: string;
  diplomaId: string;
  diploma: string;
  teacher: string;
  students: number;
  open: boolean;
  full: boolean;
}

interface Head {
  key: string;
  label: string;
  sort: keyof ClassRow | null;
}

const HEADS: Head[] = [
  { key: 'num', label: 'N°', sort: 'recordNumber' },
  { key: 'code', label: 'Classe', sort: 'code' },
  { key: 'level', label: 'Niveau', sort: 'level' },
  { key: 'program', label: 'Filière', sort: 'program' },
  { key: 'size', label: 'Effectif', sort: 'students' },
  { key: 'teacher', label: 'Enseignant principal', sort: 'teacher' },
  { key: 'state', label: 'État', sort: 'open' },
];

/**
 * Classes of the year chosen in the top bar, in the « États de réalisation » design: counts, filters, sorting,
 * selection of one or many classes to open, close, export or delete; a class is created or edited in a pop-up and
 * opened on its own page (students, subjects, timetable).
 */
@Component({
  selector: 'edu-classes-page',
  imports: [ComboboxComponent, FormsModule, ModalComponent, RouterLink, UiColumns],
  templateUrl: './classes.page.html',
})
export class ClassesPage {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  protected readonly session = inject(SessionService);
  private readonly workingYear = inject(CurrentYearService);

  protected readonly icon = AX_ICON;
  protected readonly heads = HEADS;
  /** Columns shown (« Colonnes » button) and the filters, closed until « Filtres » is clicked. */
  protected readonly columnDefs = HEADS.map((h, i) => ({ key: h.key, label: h.label, fixed: i === 1 }));
  protected readonly visibleCols = signal(HEADS.map((h) => h.key));
  private readonly layout = computed(() =>
    columnLayout(
      '38px 52px minmax(150px, 1.1fr) minmax(150px, 1.2fr) minmax(130px, 1fr) 150px minmax(150px, 1fr) 96px 150px',
      HEADS.map((h) => h.key),
      this.visibleCols(),
    ),
  );
  protected readonly cols = computed(() => this.layout().cols);
  protected readonly hiddenCols = computed(() => this.layout().hide || null);
  protected readonly filtersOpen = signal(false);

  protected readonly year = this.workingYear.year;
  protected readonly levels = signal<StudyLevel[]>([]);
  protected readonly programs = signal<Program[]>([]);
  protected readonly teachers = signal<{ id: string; name: string }[]>([]);
  protected readonly classes = signal<SchoolClass[] | null>(null);
  private readonly sizes = signal<Record<string, number>>({});
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');
  protected readonly busy = signal(false);

  protected readonly q = signal('');
  protected readonly levelFilter = signal('');
  protected readonly programFilter = signal('');
  protected readonly filter = signal<Filter>('all');
  protected readonly sort = signal<{ key: keyof ClassRow; dir: 1 | -1 }>({ key: 'code', dir: 1 });
  protected readonly page = signal(1);
  protected readonly pageSize = signal(25);
  protected readonly selected = signal<Record<string, ClassRow>>({});

  /** The pop-up: null closed, '' a new class, else the id of the class edited. */
  protected readonly editing = signal<string | null>(null);
  protected form = emptyForm();
  protected readonly formError = signal<string | null>(null);

  private readonly rowsAll = computed<ClassRow[]>(() => {
    const levels = new Map(this.levels().map((l) => [l.id, l]));
    const programs = new Map(this.programs().map((p) => [p.id, p]));
    const teachers = new Map(this.teachers().map((t) => [t.id, t.name]));
    return (this.classes() ?? []).map((c) => {
      const level = levels.get(c.studyLevelId);
      const program = level ? programs.get(level.programId) : undefined;
      const students = this.sizes()[c.id] ?? 0;
      return {
        ...c,
        level: level?.name.fr ?? level?.code ?? '—',
        programId: level?.programId ?? '',
        program: program?.name.fr ?? program?.code ?? '',
        diplomaId: program?.diplomaId ?? '',
        diploma: program?.diplomaTitle ?? '',
        teacher: c.headTeacherId ? (teachers.get(c.headTeacherId) ?? '') : '',
        students,
        open: c.active ?? true,
        full: !!c.capacity && students >= c.capacity,
      };
    });
  });

  /** Rows after the search and the level/filière filters (the chips count these). */
  private readonly searched = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.rowsAll().filter(
      (r) =>
        (!q || `${r.code} ${r.name ?? ''} ${r.level} ${r.teacher}`.toLowerCase().includes(q)) &&
        (!this.levelFilter() || r.studyLevelId === this.levelFilter()) &&
        (!this.programFilter() || r.programId === this.programFilter()),
    );
  });

  private readonly shown = computed(() => {
    const f = this.filter();
    const { key, dir } = this.sort();
    return this.searched()
      .filter((r) => f === 'all' || (f === 'open' && r.open) || (f === 'closed' && !r.open) || (f === 'full' && r.full))
      .sort((a, b) => compare(a[key], b[key]) * dir);
  });

  protected readonly rows = computed(() => {
    const start = (this.page() - 1) * this.pageSize();
    return this.shown().slice(start, start + this.pageSize());
  });

  protected readonly kpis = computed(() => {
    const all = this.rowsAll();
    const students = all.reduce((n, r) => n + r.students, 0);
    const places = all.filter((r) => r.open).reduce((n, r) => n + Math.max(0, (r.capacity ?? 0) - r.students), 0);
    return [
      {
        id: 'all' as Filter,
        label: 'Classes',
        value: all.length,
        hint: this.year()?.code ?? '',
        icon: AX_ICON.inbox,
        tone: 'blue',
      },
      {
        id: 'all' as Filter,
        label: 'Étudiants inscrits',
        value: students,
        hint: `${places} place${places > 1 ? 's' : ''} libre${places > 1 ? 's' : ''}`,
        icon: AX_ICON.users,
        tone: 'green',
      },
      {
        id: 'full' as Filter,
        label: 'Classes pleines',
        value: all.filter((r) => r.full).length,
        hint: 'Effectif ≥ capacité',
        icon: AX_ICON.clock,
        tone: 'amber',
      },
      {
        id: 'closed' as Filter,
        label: 'Fermées',
        value: all.filter((r) => !r.open).length,
        hint: 'Plus proposées',
        icon: AX_ICON.lock,
        tone: 'red',
      },
    ];
  });
  protected readonly chips = computed(() => {
    const rows = this.searched();
    return [
      { id: 'all' as Filter, label: 'Toutes', dot: '#8A93A6', count: rows.length },
      { id: 'open' as Filter, label: 'Ouvertes', dot: '#1E8E5A', count: rows.filter((r) => r.open).length },
      { id: 'full' as Filter, label: 'Pleines', dot: '#D99A1E', count: rows.filter((r) => r.full).length },
      { id: 'closed' as Filter, label: 'Fermées', dot: '#C8323C', count: rows.filter((r) => !r.open).length },
    ];
  });

  protected readonly selection = computed(() => Object.values(this.selected()));
  protected readonly selOpen = computed(() => this.selection().filter((c) => !c.open));
  protected readonly selClose = computed(() => this.selection().filter((c) => c.open));
  protected readonly allChecked = computed(() => {
    const rows = this.rows();
    return rows.length > 0 && rows.every((r) => this.selected()[r.id]);
  });
  protected readonly anyFilter = computed(
    () => !!(this.q() || this.levelFilter() || this.programFilter() || this.filter() !== 'all'),
  );
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.shown().length / this.pageSize())));
  protected readonly pages = computed(() => pageWindow(this.page(), this.pageCount()));
  protected readonly pageText = computed(() => {
    const t = this.shown().length;
    if (t === 0) {
      return 'Aucune classe';
    }
    const from = (this.page() - 1) * this.pageSize() + 1;
    return `${from}–${Math.min(t, this.page() * this.pageSize())} sur ${t}`;
  });
  /** The levels a new class may take: active ones. */
  protected readonly activeLevels = computed(() => this.levels().filter((l) => l.active));

  constructor() {
    this.api.get<StudyLevel[]>('/parametrage/study-levels').subscribe({ next: (l) => this.levels.set(l) });
    this.api.get<Program[]>('/parametrage/programs').subscribe({ next: (p) => this.programs.set(p) });
    if (this.session.can('Teacher', 'READ')) {
      this.api
        .get<{ id: string; person: { firstName: string | null; lastName: string | null } }[]>('/pedagogie/teachers')
        .subscribe((list) =>
          this.teachers.set(
            list
              .map((t) => ({
                id: t.id,
                name: `${(t.person.lastName ?? '').toUpperCase()} ${t.person.firstName ?? ''}`.trim(),
              }))
              .sort((a, b) => a.name.localeCompare(b.name, 'fr')),
          ),
        );
    }
    this.workingYear.load();
    effect(() => {
      const id = this.year()?.id;
      if (id) {
        untracked(() => {
          this.selected.set({});
          this.page.set(1);
          this.reload();
        });
      }
    });
  }

  protected reload(): void {
    const yearId = this.year()?.id;
    if (!yearId) {
      return;
    }
    this.api.get<SchoolClass[]>('/parametrage/school-classes', { academicYearId: yearId }).subscribe({
      next: (list) => {
        this.classes.set(list);
        this.error.set(null);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
    if (this.session.can('Enrollment', 'READ')) {
      this.api
        .get<{ schoolClassId: string | null; status: string }[]>('/scolarite/enrollments', { academicYearId: yearId })
        .subscribe((list) => {
          const sizes: Record<string, number> = {};
          list
            .filter((e) => e.schoolClassId && e.status === 'ENROLLED')
            .forEach((e) => (sizes[e.schoolClassId as string] = (sizes[e.schoolClassId as string] ?? 0) + 1));
          this.sizes.set(sizes);
        });
    }
  }

  protected search(value: string): void {
    this.q.set(value);
    this.page.set(1);
  }

  protected setFilter(which: 'level' | 'program', value: string): void {
    (which === 'level' ? this.levelFilter : this.programFilter).set(value);
    this.page.set(1);
  }

  protected pick(filter: Filter): void {
    this.filter.set(this.filter() === filter && filter !== 'all' ? 'all' : filter);
    this.page.set(1);
  }

  protected clearFilters(): void {
    this.q.set('');
    this.levelFilter.set('');
    this.programFilter.set('');
    this.filter.set('all');
    this.page.set(1);
  }

  protected sortBy(h: Head): void {
    if (!h.sort) {
      return;
    }
    const s = this.sort();
    this.sort.set({ key: h.sort, dir: s.key === h.sort ? (s.dir === 1 ? -1 : 1) : 1 });
  }

  protected sortIcon(h: Head): string {
    const s = this.sort();
    return s.key !== h.sort ? 'm7 15 5 5 5-5M7 9l5-5 5 5' : s.dir === 1 ? 'm7 14 5-5 5 5' : 'm7 10 5 5 5-5';
  }

  protected goTo(page: number): void {
    this.page.set(Math.min(Math.max(1, page), this.pageCount()));
  }

  protected setPageSize(size: string): void {
    this.pageSize.set(Number(size));
    this.page.set(1);
  }

  protected toggle(c: ClassRow): void {
    this.selected.update((sel) => {
      const next = { ...sel };
      if (next[c.id]) {
        delete next[c.id];
      } else {
        next[c.id] = c;
      }
      return next;
    });
  }

  protected toggleAll(): void {
    const rows = this.rows();
    const all = this.allChecked();
    this.selected.update((sel) => {
      const next = { ...sel };
      rows.forEach((r) => (all ? delete next[r.id] : (next[r.id] = r)));
      return next;
    });
  }

  /** Share of the capacity taken, for the bar (0 to 100). */
  protected fill(c: ClassRow): number {
    return c.capacity ? Math.min(100, Math.round((c.students / c.capacity) * 100)) : 0;
  }

  // ---- Create or edit ----

  protected openForm(c: ClassRow | null): void {
    this.formError.set(null);
    this.form = c
      ? {
          code: c.code,
          name: c.name ?? '',
          capacity: c.capacity,
          studyLevelId: c.studyLevelId,
          headTeacherId: c.headTeacherId ?? '',
        }
      : emptyForm();
    this.editing.set(c ? c.id : '');
  }

  protected save(): void {
    const id = this.editing();
    const yearId = this.year()?.id;
    if (id === null || !yearId) {
      return;
    }
    if (!this.form.code.trim() || !this.form.studyLevelId) {
      this.formError.set('Indiquez le code et le niveau de la classe.');
      return;
    }
    const current = id ? (this.classes() ?? []).find((c) => c.id === id) : undefined;
    const body = {
      code: this.form.code.trim(),
      name: this.form.name.trim() || null,
      capacity: this.form.capacity || null,
      studyLevelId: this.form.studyLevelId,
      academicYearId: yearId,
      headTeacherId: this.form.headTeacherId || null,
      // Kept as they are: edited on the class's own page.
      siteId: current?.siteId ?? null,
      defaultRoomId: current?.defaultRoomId ?? null,
      externalId: current?.externalId ?? null,
    };
    this.busy.set(true);
    const call = id
      ? this.api.put(`/parametrage/school-classes/${id}`, body)
      : this.api.post('/parametrage/school-classes', body);
    call.subscribe({
      next: () => {
        this.busy.set(false);
        this.editing.set(null);
        this.notice.set(id ? `Classe ${body.code} modifiée.` : `Classe ${body.code} créée.`);
        this.reload();
      },
      error: (e) => {
        this.busy.set(false);
        this.formError.set(errorMessage(e));
      },
    });
  }

  // ---- Open, close, delete ----

  protected async setOpen(rows: ClassRow[], open: boolean): Promise<void> {
    if (!open) {
      const ok = await this.confirm.ask({
        title: rows.length === 1 ? `Fermer la classe ${rows[0].code}` : `Fermer ${rows.length} classes`,
        message:
          'Une classe fermée n’est plus proposée pour les inscriptions et les emplois du temps. Ses étudiants restent inscrits.',
        confirmLabel: 'Fermer',
        danger: true,
      });
      if (!ok) {
        return;
      }
    }
    this.busy.set(true);
    forkJoin(
      rows.map((c) =>
        this.api.put(`/states/SchoolClass/${c.id}`, { action: open ? 'ACTIVATE' : 'DEACTIVATE' }).pipe(
          map(() => null as string | null),
          catchError((err) => of(`${c.code} : ${errorMessage(err)}`)),
        ),
      ),
    ).subscribe((results) =>
      this.after(results, (n) => `${plural(n, 'classe')} ${open ? 'ouverte' : 'fermée'}${n > 1 ? 's' : ''}.`),
    );
  }

  protected async remove(rows: ClassRow[]): Promise<void> {
    const ok = await this.confirm.ask({
      title: rows.length === 1 ? `Supprimer la classe ${rows[0].code}` : `Supprimer ${rows.length} classes`,
      message:
        'La classe ne sera plus dans les listes ; ce qui y fait référence reste consultable. Une classe qui a des étudiants est refusée.',
      confirmLabel: 'Supprimer',
      danger: true,
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    forkJoin(
      rows.map((c) =>
        this.api.delete(`/archive/SchoolClass/${c.id}`).pipe(
          map(() => null as string | null),
          catchError((err) => of(`${c.code} : ${errorMessage(err)}`)),
        ),
      ),
    ).subscribe((results) => this.after(results, (n) => `${plural(n, 'classe')} supprimée${n > 1 ? 's' : ''}.`));
  }

  private after(results: (string | null)[], message: (n: number) => string): void {
    this.busy.set(false);
    this.selected.set({});
    const failed = results.filter((r): r is string => !!r);
    const done = results.length - failed.length;
    this.notice.set(done > 0 ? message(done) : null);
    this.error.set(failed.length ? failed.join(' ; ') : null);
    this.reload();
  }

  // ---- Export ----

  protected exportSelection(): void {
    this.csv(this.selection(), `classes-selection-${today()}.csv`);
  }

  protected exportAll(): void {
    this.csv(this.shown(), `classes-${this.year()?.code ?? ''}-${today()}.csv`);
  }

  private csv(rows: ClassRow[], file: string): void {
    downloadCsv(
      file,
      ['N°', 'Classe', 'Nom', 'Niveau', 'Filière', 'Diplôme', 'Étudiants', 'Capacité', 'Enseignant principal', 'État'],
      rows.map((c) => [
        c.recordNumber ?? '',
        c.code,
        c.name,
        c.level,
        c.program,
        c.diploma,
        c.students,
        c.capacity,
        c.teacher,
        c.open ? 'Ouverte' : 'Fermée',
      ]),
    );
  }
}

function emptyForm() {
  return { code: '', name: '', capacity: 30 as number | null, studyLevelId: '', headTeacherId: '' };
}

function compare(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }
  if (typeof a === 'boolean' && typeof b === 'boolean') {
    return Number(b) - Number(a);
  }
  return String(a ?? '').localeCompare(String(b ?? ''), 'fr', { numeric: true });
}
