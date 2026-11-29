import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService, ASSESSMENT_TYPE, LocalizedText, SessionService, errorMessage } from '@edu/core';
import {
  ComboboxComponent,
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  ModalComponent,
  RecordCard,
  RecordViewsComponent,
  RowAction,
  RowActionsComponent,
  applyFilters,
  optionsOf,
} from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import { toneOfBadge } from '../../shared/record-text';
import { Evaluation, GRID_STATUS } from './exams.model';
import { GridActions } from './grid-actions.service';

interface AssignmentOption {
  id: string;
  subjectCode: string;
  subjectName: LocalizedText;
  teacherName: string | null;
  sessionType: string;
}

const PAGE_SIZE = 25;

/** Évaluations: every assessment of the year chosen in the top bar, filtered on any of its fields. */
@Component({
  selector: 'edu-evaluations-page',
  imports: [
    ComboboxComponent,
    DatePipe,
    DecimalPipe,
    FilterBarComponent,
    FormsModule,
    IconComponent,
    ModalComponent,
    RecordViewsComponent,
    RowActionsComponent,
  ],
  templateUrl: './evaluations.page.html',
})
export class EvaluationsPage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly gridActions = inject(GridActions);
  protected readonly session = inject(SessionService);
  protected readonly year = inject(CurrentYearService);

  protected readonly assessmentLabels = ASSESSMENT_TYPE;
  protected readonly statuses = GRID_STATUS;
  /** Null while loading. */
  protected readonly evaluations = signal<Evaluation[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly filters = signal<FilterValues>({});
  protected readonly page = signal(0);
  protected readonly pageSize = PAGE_SIZE;

  protected readonly periods = computed(() => this.year.year()?.periods ?? []);
  /** Each assessment with its semester's name and whether every student has a grade. */
  protected readonly rows = computed(() => {
    const periods = new Map(this.periods().map((p) => [p.id, p.name.fr ?? p.code]));
    return (this.evaluations() ?? []).map((e) => ({
      ...e,
      period: periods.get(e.academicPeriodId) ?? '—',
      complete: String(e.students > 0 && e.graded >= e.students),
    }));
  });
  protected readonly fields = computed<FilterField[]>(() => {
    const distinct = (key: 'classCode' | 'teacherName' | 'subjectName') =>
      [...new Set(this.rows().map((r) => r[key]))]
        .filter((v): v is string => !!v)
        .sort()
        .map((v) => ({ value: v, label: v }));
    return [
      { key: 'classCode', label: 'Classe', type: 'select', options: distinct('classCode') },
      { key: 'subjectName', label: 'Matière', type: 'select', options: distinct('subjectName') },
      { key: 'subjectCode', label: 'Code matière' },
      { key: 'teacherName', label: 'Enseignant', type: 'select', options: distinct('teacherName') },
      {
        key: 'academicPeriodId',
        label: 'Semestre',
        type: 'select',
        options: this.periods().map((p) => ({ value: p.id, label: p.name.fr ?? p.code })),
      },
      { key: 'assessmentType', label: 'Type', type: 'select', options: optionsOf(ASSESSMENT_TYPE) },
      {
        key: 'status',
        label: 'Statut',
        type: 'select',
        options: Object.entries(GRID_STATUS).map(([value, s]) => ({ value, label: s.label })),
      },
      {
        key: 'complete',
        label: 'Notes',
        type: 'select',
        options: [
          { value: 'true', label: 'Complètes' },
          { value: 'false', label: 'Incomplètes' },
        ],
      },
      { key: 'average', label: 'Moyenne' },
      { key: 'lowest', label: 'Note min.' },
      { key: 'highest', label: 'Note max.' },
      { key: 'maxScore', label: 'Barème' },
      { key: 'confirmedAt', label: 'Confirmée le', type: 'date' },
      { key: 'publishedAt', label: 'Publiée le', type: 'date' },
    ];
  });
  protected readonly shown = computed(() => applyFilters(this.rows(), this.fields(), this.filters()));
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.shown().length / PAGE_SIZE)));
  protected readonly pageRows = computed(() =>
    this.shown().slice(this.page() * PAGE_SIZE, (this.page() + 1) * PAGE_SIZE),
  );
  protected readonly card = (e: ReturnType<typeof this.shown>[number]): RecordCard => ({
    title: e.subjectName ?? '—',
    subtitle: `${e.classCode ?? ''}, ${ASSESSMENT_TYPE[e.assessmentType] ?? e.assessmentType}`,
    status: { label: GRID_STATUS[e.status].label, tone: toneOfBadge(GRID_STATUS[e.status].badge) },
    measure: { value: e.graded, max: e.students, text: `${e.graded} / ${e.students} notes` },
    facts: [
      ['Semestre', e.period],
      ['Moyenne', e.average],
    ],
  });

  protected readonly creating = signal(false);
  protected readonly options = signal<AssignmentOption[]>([]);
  protected form = { classId: '', teachingAssignmentId: '', academicPeriodId: '', assessmentType: 'EXAM' };

  constructor() {
    this.year.load();
    effect(() => {
      if (this.year.year()) {
        untracked(() => this.load());
      }
    });
    // A filter starts again from the first page.
    effect(() => {
      this.filters();
      this.page.set(0);
    });
  }

  protected load(): void {
    const ids = this.periods().map((p) => p.id);
    if (ids.length === 0) {
      this.evaluations.set([]);
      return;
    }
    this.api.get<Evaluation[]>('/examens/evaluations', { academicPeriodIds: ids.join(',') }).subscribe({
      next: (list) => this.evaluations.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected startCreate(): void {
    this.form = {
      classId: '',
      teachingAssignmentId: '',
      academicPeriodId: this.periods()[0]?.id ?? '',
      assessmentType: 'EXAM',
    };
    this.options.set([]);
    this.creating.set(true);
  }

  protected selectClass(classId: string): void {
    this.form.classId = classId;
    this.form.teachingAssignmentId = '';
    this.api.get<AssignmentOption[]>('/pedagogie/assignments', { schoolClassId: classId }).subscribe({
      next: (list) => this.options.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected create(): void {
    const { teachingAssignmentId, academicPeriodId, assessmentType } = this.form;
    this.api.post('/examens/grade-grids', { teachingAssignmentId, academicPeriodId, assessmentType }).subscribe({
      next: () => {
        this.creating.set(false);
        this.error.set(null);
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected actionsOf(e: Evaluation): (RowAction | null)[] {
    const what = `l’évaluation de ${e.subjectName ?? 'cette matière'} (${e.classCode ?? ''})`;
    const enter = () =>
      void this.router.navigate(['/saisie-notes'], {
        queryParams: { classe: e.schoolClassId, periode: e.academicPeriodId, matiere: e.subjectName },
      });
    return this.gridActions.of(e, what, enter, () => this.load());
  }
}
