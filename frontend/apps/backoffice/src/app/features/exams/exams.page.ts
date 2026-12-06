import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService, ASSESSMENT_TYPE, errorMessage, SessionService } from '@edu/core';
import {
  RowAction,
  RowActionsComponent,
  RecordActionsDirective,
  RecordViewsComponent,
  RecordCard,
  ComboboxComponent,
  FilterBarComponent,
  FilterField,
  FilterValues,
  applyFilters,
  optionsOf,
  EmptyStateComponent,
  toastSignal,
} from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import {
  GRADE_REASON,
  GRID_STATUS,
  Grid,
  ReportCard,
  SheetLine,
  cellProblem,
  changesOf,
  isComplete,
  isLocked,
  sheetOf,
} from './exams.model';
import { GridActions } from './grid-actions.service';
import { forkJoin } from 'rxjs';
import { toneOfBadge } from '../../shared/record-text';
import { RecordActions } from '../../shared/record-actions.service';

type Tab = 'cards' | 'sheet' | 'grids';

const TITLES: Record<Tab, string> = { cards: 'Bulletins', sheet: 'Saisie des notes', grids: 'Grilles de notes' };

/** Bulletins, Saisie des notes and Grilles de notes: a class's report cards, grade sheet and grids, a screen each. */
@Component({
  selector: 'edu-exams-page',
  imports: [
    EmptyStateComponent,
    RowActionsComponent,
    NgTemplateOutlet,
    RecordActionsDirective,
    RecordViewsComponent,
    ComboboxComponent,
    DecimalPipe,
    FormsModule,
    FilterBarComponent,
  ],
  templateUrl: './exams.page.html',
})
export class ExamsPage {
  protected readonly assessmentLabels = ASSESSMENT_TYPE;
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly actionsOfGrid = inject(GridActions);

  protected readonly year = inject(CurrentYearService);
  protected readonly canEnter = this.session.can('GradeEntry', 'WRITE');
  protected readonly statuses = GRID_STATUS;
  protected readonly reasons = Object.entries(GRADE_REASON);
  private readonly route = inject(ActivatedRoute);
  /** One menu entry each (route data `tab`). */
  protected readonly tab = signal<Tab>(this.route.snapshot.data['tab'] ?? 'cards');
  protected readonly title = TITLES[this.tab()];
  protected readonly notice = toastSignal('success');

  /** The classes and semesters of the grids, for the « Classe » and « Semestre » filters. */
  private readonly classOptions = computed(() =>
    [...new Map(this.grids().map((g) => [g.schoolClassId ?? '', g.classCode ?? '—'])).entries()]
      .filter(([value]) => !!value)
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );
  private readonly periodOptions = computed(() =>
    (this.year.year()?.periods ?? []).map((p) => ({ value: p.id, label: p.name.fr ?? '' })),
  );
  protected periodLabel(id: string | undefined): string {
    return this.periodOptions().find((p) => p.value === id)?.label ?? '—';
  }

  /**
   * Saisie des notes: every grade of the year's grids, filtered; once a class and a subject are chosen in the filters,
   * the sheet to enter them (the subject's grids side by side).
   */
  protected readonly sheetFilters = signal<FilterValues>({});
  protected readonly sheetFields = computed<FilterField[]>(() => [
    { key: 'schoolClassId', label: 'Classe', type: 'select', options: this.classOptions() },
    { key: 'academicPeriodId', label: 'Semestre', type: 'select', options: this.periodOptions() },
    {
      key: 'subjectName',
      label: 'Matière',
      type: 'select',
      options: [...new Set(this.grids().map((g) => g.subjectName))].sort().map((s) => ({ value: s, label: s })),
    },
    { key: 'assessmentType', label: 'Évaluation', type: 'select', options: optionsOf(ASSESSMENT_TYPE) },
  ]);
  private readonly sheetSource = computed(() =>
    applyFilters(this.grids(), this.sheetFields(), { ...this.sheetFilters(), q: '' }),
  );
  protected readonly entering = computed(
    () => !!this.sheetFilters()['schoolClassId']?.trim() && !!this.sheetFilters()['subjectName']?.trim(),
  );
  protected readonly sheetGrids = computed(() => (this.entering() ? this.sheetSource() : []));
  protected readonly sheet = computed<SheetLine[]>(() => sheetOf(this.sheetGrids()));
  private readonly sheetQuery = computed(() => (this.sheetFilters()['q'] ?? '').trim().toLowerCase());
  protected readonly shownLines = computed(() =>
    this.sheet().filter((l) => `${l.fullName} ${l.matricule}`.toLowerCase().includes(this.sheetQuery())),
  );
  /** Every grade of the filtered grids, one line each (the list shown before a class and a subject are chosen). */
  protected readonly notes = computed(() =>
    this.sheetSource()
      .flatMap((g) => g.rows.map((r) => ({ g, r })))
      .filter(({ r }) => `${r.fullName} ${r.matricule}`.toLowerCase().includes(this.sheetQuery())),
  );
  // shortcut: the list shows the first 300 grades, filters narrow it; page it when a year holds many more.
  protected readonly shownNotes = computed(() => this.notes().slice(0, 300));
  protected readonly reasonLabels = GRADE_REASON;
  protected readonly locked = isLocked;
  protected readonly complete = isComplete;
  protected readonly editable = computed(() => this.canEnter && this.sheetGrids().some((g) => !isLocked(g)));
  protected readonly grids = signal<Grid[]>([]);
  protected readonly cards = signal<ReportCard[]>([]);
  protected readonly error = toastSignal('error');
  protected readonly gridFields = computed<FilterField[]>(() => [
    { key: 'schoolClassId', label: 'Classe', type: 'select', options: this.classOptions() },
    { key: 'academicPeriodId', label: 'Semestre', type: 'select', options: this.periodOptions() },
    { key: 'subjectName', label: 'Matière' },
    { key: 'assessmentType', label: 'Évaluation', type: 'select', options: optionsOf(ASSESSMENT_TYPE) },
    {
      key: 'status',
      label: 'Statut',
      type: 'select',
      options: Object.entries(GRID_STATUS).map(([value, s]) => ({ value, label: s.label })),
    },
  ]);
  protected readonly gridFilters = signal<FilterValues>({});
  protected readonly shownGrids = computed(() => applyFilters(this.grids(), this.gridFields(), this.gridFilters()));
  protected readonly gridCard = (g: ReturnType<typeof this.shownGrids>[number]): RecordCard => ({
    title: g.subjectName,
    subtitle: this.assessmentLabels[g.assessmentType] ?? g.assessmentType,
    status: { label: GRID_STATUS[g.status].label, tone: toneOfBadge(GRID_STATUS[g.status].badge) },
  });
  protected readonly cardFields: FilterField[] = [
    { key: 'fullName', label: 'Apprenant' },
    { key: 'matricule', label: 'Matricule' },
    { key: 'rankInClass', label: 'Rang' },
    { key: 'average', label: 'Moyenne' },
    { key: 'creditsEarned', label: 'Crédits' },
    { key: 'appreciation', label: 'Appréciation' },
    {
      key: 'published',
      label: 'Publication',
      type: 'select',
      options: [
        { value: 'true', label: 'Publié' },
        { value: 'false', label: 'Non publié' },
      ],
    },
  ];
  protected readonly cardFilters = signal<FilterValues>({});
  protected readonly shownCards = computed(() => applyFilters(this.cards(), this.cardFields, this.cardFilters()));
  protected readonly reportCard = (c: ReturnType<typeof this.shownCards>[number]): RecordCard => ({
    title: c.fullName ?? '—',
    subtitle: c.matricule,
    measure: c.average === null ? null : { value: c.average, max: 20, text: c.average.toFixed(2).replace('.', ',') },
    status: c.published ? { label: 'Publié', tone: 'success' } : { label: 'Non publié', tone: 'warning' },
    facts: [
      ['Rang', c.rankInClass],
      ['Crédits', c.creditsEarned],
      ['Appréciation', c.appreciation],
    ],
  });
  protected classId = '';
  protected periodId = '';

  constructor() {
    this.year.load();
    // Another year chosen in the top bar: its classes and semesters differ, so the choice starts again.
    effect(() => {
      const year = this.year.year();
      untracked(() => {
        // Opened from an evaluation: its class, semester and subject.
        const asked = this.route.snapshot.queryParamMap;
        const here = year?.periods?.some((p) => p.id === asked.get('periode'));
        this.classId = (here && asked.get('classe')) || '';
        this.periodId = (here && asked.get('periode')) || year?.periods?.[0]?.id || '';
        this.grids.set([]);
        this.cards.set([]);
        if (this.tab() !== 'cards') {
          // Saisie and Grilles list every grid of the year; one opened from an evaluation starts filtered on it.
          const preset: FilterValues = {};
          if (here && asked.get('classe')) {
            preset['schoolClassId'] = asked.get('classe') ?? '';
            preset['academicPeriodId'] = asked.get('periode') ?? '';
            preset['subjectName'] = asked.get('matiere') ?? '';
          }
          this.sheetFilters.set(preset);
          this.loadAll();
        } else if (this.classId) {
          this.load();
        }
      });
    });
  }

  /** Every grid of the year's semesters (Saisie des notes and Grilles de notes). */
  private loadAll(): void {
    const ids = (this.year.year()?.periods ?? []).map((p) => p.id);
    if (ids.length === 0) {
      return;
    }
    this.api.get<Grid[]>('/examens/grade-grids', { academicPeriodIds: ids.join(',') }).subscribe({
      next: (list) => this.grids.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected load(): void {
    if (this.tab() !== 'cards') {
      this.loadAll();
      return;
    }
    if (!this.periodId) {
      this.periodId = this.year.year()?.periods?.[0]?.id ?? '';
    }
    if (!this.classId || !this.periodId) {
      return;
    }
    const query = {
      schoolClassId: this.classId,
      academicPeriodId: this.periodId,
    };
    this.api.get<Grid[]>('/examens/grade-grids', query).subscribe({
      next: (list) => this.grids.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<ReportCard[]>('/examens/report-cards', query).subscribe({
      next: (list) => this.cards.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  /** Saves every grid of the sheet that changed, all or none of the checks first. */
  protected saveSheet(confirm?: Grid): void {
    const saves = [];
    for (const [i, grid] of this.sheetGrids().entries()) {
      const cells = this.sheet().map((l) => l.cells[i]);
      for (const line of this.sheet()) {
        const cell = line.cells[i];
        const problem = cell && cellProblem(cell, grid.maxScore);
        if (problem) {
          this.error.set(`${line.fullName} : ${problem}`);
          return;
        }
      }
      const grades = isLocked(grid) ? [] : changesOf(grid, cells);
      if (grades.length > 0) {
        saves.push(this.api.put<Grid>(`/examens/grade-grids/${grid.id}/grades`, { grades }));
      }
    }
    const done = () => (confirm ? this.confirmGrid(confirm) : this.saved('Notes enregistrées.'));
    if (saves.length === 0) {
      done();
      return;
    }
    forkJoin(saves).subscribe({ next: done, error: (e) => this.error.set(errorMessage(e)) });
  }

  private confirmGrid(grid: Grid): void {
    this.api.post(`/examens/grade-grids/${grid.id}/confirm`, {}).subscribe({
      next: () => this.saved('Grille confirmée : elle peut être publiée.'),
      error: (e) => {
        this.error.set(errorMessage(e));
        this.load();
      },
    });
  }

  private saved(message: string): void {
    this.error.set(null);
    this.notice.set(message);
    this.load();
  }

  private post(path: string): void {
    this.api.post<ReportCard[]>(path, { schoolClassId: this.classId, academicPeriodId: this.periodId }).subscribe({
      next: (cards) => {
        this.error.set(null);
        this.cards.set(cards);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected gridActions(g: Grid): (RowAction | null)[] {
    const enter = () =>
      void this.router.navigate(['/saisie-notes'], {
        queryParams: { classe: g.schoolClassId, periode: g.academicPeriodId, matiere: g.subjectName },
      });
    return this.actionsOfGrid.of(g, `les notes de ${g.subjectName}`, enter, () => this.load());
  }

  /** The report cards of the whole class. */
  protected cardsActions(): (RowAction | null)[] {
    const ref = { type: 'ReportCard', id: '', what: 'les bulletins de cette classe' };
    const none = this.cards().length === 0 ? 'calculez-les d’abord' : null;
    const body = { schoolClassId: this.classId, academicPeriodId: this.periodId };
    const post = (path: string) => () => this.api.post(`/examens/report-cards/${path}`, body);
    const done = () => this.load();
    return [
      this.session.can('ReportCard', 'CREATE')
        ? { kind: 'move', label: 'Calculer les bulletins', run: () => this.post('/examens/report-cards/generate') }
        : null,
      this.act.call(ref, 'publish', post('publish'), done, { label: 'Publier tous les bulletins', off: none }),
      this.act.call(ref, 'unpublish', post('unpublish'), done, {
        label: 'Dépublier tous les bulletins',
        confirm: `Dépublier ${ref.what} ?`,
        off: none ?? (this.cards().some((c) => c.published) ? null : 'aucun n’est publié'),
      }),
    ];
  }

  protected cardActions(c: ReportCard): (RowAction | null)[] {
    const ref = { type: 'ReportCard', id: c.id, what: `le bulletin de ${c.fullName ?? 'cet étudiant'}` };
    const done = () => this.load();
    return [
      { kind: 'view', label: 'Ouvrir la fiche', link: ['/apprenants', c.studentId] },
      c.published
        ? this.act.state(ref, 'unpublish', 'UNPUBLISH', done)
        : this.act.state(ref, 'publish', 'PUBLISH', done),
    ];
  }
}
