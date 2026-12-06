import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ASSESSMENT_TYPE, ApiService, SessionService, errorMessage } from '@edu/core';
import {
  ComboboxComponent,
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  ModalComponent,
  applyFilters,
  optionsOf,
  RowAction,
  RowActionsComponent,
  EmptyStateComponent,
  toastSignal,
} from '@edu/ui';
import { PlanSubject, StudyPlan, SUBJECT_RHYTHM, Subject, hourParts, hoursBar, weightsText } from './catalog.model';
import { LineBar, LineRowComponent } from '../../shared/line-row.component';
import { RecordActions } from '../../shared/record-actions.service';
import { CurrentYearService } from '../../core/current-year.service';
import {
  PathLevel,
  PathOption,
  UnitRow,
  UnitSubjectRow,
  semesterLabel,
  unitRows,
  unitSubjectRows,
} from './units.model';

/** Which list the page shows (route data `only`). */
type View = 'units' | 'subjects';
type Dialog = 'unit' | 'subject' | 'copy';

const YES_NO = { true: 'Oui', false: 'Non' };
const SEMESTERS = [1, 2];

/**
 * Unités (paniers de matières) and Matières des unités. A unit belongs to the study plan of a level and a semester;
 * its subjects carry their coefficient, hours, grade weights and rules (eliminatory mark, deferral, optional).
 */
@Component({
  selector: 'edu-units-page',
  imports: [
    EmptyStateComponent,
    RowActionsComponent,
    LineRowComponent,
    ComboboxComponent,
    FormsModule,
    IconComponent,
    ModalComponent,
    FilterBarComponent,
  ],
  templateUrl: './units.page.html',
})
export class UnitsPage {
  protected readonly session = inject(SessionService);
  protected readonly act = inject(RecordActions);
  private readonly api = inject(ApiService);
  /** Each academic year has its own study plans: the page shows those of the year chosen in the top bar. */
  protected readonly year = inject(CurrentYearService);
  /** The years whose plans can be copied into the chosen one. */
  protected readonly otherYears = computed(() =>
    this.year
      .years()
      .filter((y) => y.id !== this.year.year()?.id)
      .sort((a, b) => b.startDate.localeCompare(a.startDate)),
  );
  protected copyFrom = '';

  protected readonly view: View = inject(ActivatedRoute).snapshot.data['only'] ?? 'units';
  protected readonly title = this.view === 'units' ? 'Unités' : 'Matières des unités';
  protected readonly semesters = SEMESTERS;
  protected readonly rhythms = SUBJECT_RHYTHM;
  protected readonly rhythmKeys = Object.keys(SUBJECT_RHYTHM);
  protected readonly semesterLabel = semesterLabel;

  protected readonly plans = signal<StudyPlan[]>([]);
  protected readonly levels = signal<PathLevel[]>([]);
  protected readonly programs = signal<PathOption[]>([]);
  protected readonly specializations = signal<PathOption[]>([]);
  protected readonly diplomas = signal<PathOption[]>([]);
  protected readonly subjects = signal<Subject[]>([]);
  protected readonly filters = signal<FilterValues>({});
  protected readonly dialog = signal<Dialog | null>(null);
  protected readonly editId = signal<string | null>(null);
  /** The units opened to show their subjects. */
  protected readonly opened = signal<ReadonlySet<string>>(new Set());
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');

  protected readonly units = computed(() => unitRows(this.plans(), this.levels(), this.programs()));
  protected readonly unitSubjects = computed(() => unitSubjectRows(this.units(), ASSESSMENT_TYPE));

  /** The path filters (diplôme → niveau) shared by both lists. */
  private readonly pathFields = computed<FilterField[]>(() => [
    { key: 'diplomaId', label: 'Diplôme', type: 'select', options: this.diplomas().map((d) => opt(d.id, nameOf(d))) },
    {
      key: 'programId',
      label: 'Filière',
      type: 'select',
      options: this.programs().map((p) => opt(p.id, nameOf(p))),
    },
    {
      key: 'specializationId',
      label: 'Spécialité',
      type: 'select',
      options: this.specializations().map((s) => opt(s.id, nameOf(s))),
    },
    {
      key: 'levelId',
      label: 'Niveau',
      type: 'select',
      options: this.levels().map((l) => opt(l.id, l.name.fr ?? l.code)),
    },
    {
      key: 'semester',
      label: 'Période',
      type: 'select',
      options: SEMESTERS.map((n) => opt(semesterLabel(n), semesterLabel(n))),
    },
  ]);

  protected readonly fields = computed<FilterField[]>(() =>
    this.view === 'units'
      ? [
          { key: 'name', label: 'Unité' },
          { key: 'code', label: 'Code' },
          ...this.pathFields(),
          { key: 'coefficient', label: 'Coefficient' },
          { key: 'credits', label: 'Crédits' },
        ]
      : [
          ...this.pathFields(),
          {
            key: 'unitId',
            label: 'Unité',
            type: 'select',
            options: this.units().map((u) => opt(u.id, `${u.name} · ${u.semester}`)),
          },
          {
            key: 'subjectId',
            label: 'Matière',
            type: 'select',
            options: this.subjects().map((s) => opt(s.id, s.name.fr ?? s.code)),
          },
          { key: 'subjectCode', label: 'Code' },
          { key: 'subjectName', label: 'Libellé matière' },
          { key: 'regime', label: "Régime d'évaluation" },
          { key: 'deferred', label: 'Reporté', type: 'select', options: optionsOf(YES_NO) },
          { key: 'optional', label: 'Matière optionnelle', type: 'select', options: optionsOf(YES_NO) },
        ],
  );
  protected readonly shownUnits = computed(() => applyFilters(this.units(), this.fields(), this.filters()));
  protected readonly shownSubjects = computed(() => applyFilters(this.unitSubjects(), this.fields(), this.filters()));

  /** The units under their level and semester, with what they add up to. */
  protected readonly unitGroups = computed(() =>
    groupBy(this.shownUnits(), (u) => `${u.level} · ${u.semester}`).map((g) => ({
      ...g,
      note: `${plural(g.rows.length, 'unité')} · coefficient ${sumOf(g.rows, (u) => u.coefficient)} · ${sumOf(g.rows, (u) => u.credits)} crédits`,
    })),
  );
  protected readonly subjectGroups = computed(() =>
    groupBy(this.shownSubjects(), (s) => `${s.unit} · ${s.level} · ${s.semester}`).map((g) => ({
      ...g,
      note: plural(g.rows.length, 'matière'),
    })),
  );
  protected readonly allOpen = computed(() => this.shownUnits().every((u) => this.opened().has(u.id)));

  protected toggleAll(): void {
    this.opened.set(new Set(this.allOpen() ? [] : this.shownUnits().map((u) => u.id)));
  }

  protected unitHours(u: UnitRow): LineBar {
    const parts = u.subjects.map(hourParts);
    return hoursBar([0, 1, 2, 3].map((i) => parts.reduce((sum, p) => sum + p[i], 0)));
  }

  protected subjectHours(s: PlanSubject): LineBar {
    return hoursBar(hourParts(s));
  }

  protected subjectDetail(s: PlanSubject): string {
    const regime = weightsText(s.assessments, ASSESSMENT_TYPE);
    return [s.subjectCode, s.optional ? 'optionnelle' : '', regime].filter(Boolean).join(' · ');
  }

  protected regimeBar(s: UnitSubjectRow): LineBar | null {
    const weights = s.planSubject.assessments.map((a) => a.weightPercent);
    return s.regime ? { parts: weights, total: 100, text: s.regime } : null;
  }

  /** Unit form: a new unit goes in the study plan of its level and semester (the server makes it if missing). */
  protected unitForm = emptyUnit();

  /** Subject form; `unitId` is fixed when it was opened from a unit. */
  protected subjectForm = emptySubject();
  protected readonly unitFixed = signal(false);

  constructor() {
    this.load<PathLevel[]>('/parametrage/study-levels', this.levels);
    this.load<PathOption[]>('/parametrage/programs', this.programs);
    this.load<PathOption[]>('/parametrage/specializations', this.specializations);
    this.load<PathOption[]>('/parametrage/diplomas', this.diplomas);
    this.load<Subject[]>('/pedagogie/subjects', this.subjects);
    this.year.load();
    effect(() => {
      if (this.year.year()) {
        untracked(() => this.loadPlans());
      }
    });
  }

  protected openCopy(): void {
    this.copyFrom = this.otherYears()[0]?.id ?? '';
    this.dialog.set('copy');
  }

  /** Copies the plans of another year into the chosen one; levels already planned this year are left alone. */
  protected copyPlans(): void {
    const toYearId = this.year.year()?.id;
    const from = this.year.years().find((y) => y.id === this.copyFrom);
    if (!toYearId || !from) {
      return;
    }
    this.api
      .post<{ copied: number; skipped: number }>('/pedagogie/study-plans/copy', { fromYearId: from.id, toYearId })
      .subscribe({
        next: (r) => {
          this.dialog.set(null);
          const kept =
            r.skipped > 0
              ? ` ${r.skipped} déjà présent${r.skipped > 1 ? 's' : ''}, gardé${r.skipped > 1 ? 's' : ''} tel${r.skipped > 1 ? 's' : ''} quel${r.skipped > 1 ? 's' : ''}.`
              : '';
          if (r.copied === 0 && r.skipped === 0) {
            this.error.set(`L’année ${from.code} n’a aucun plan d’études à copier.`);
          } else {
            this.notice.set(
              `${r.copied} plan${r.copied > 1 ? 's' : ''} copié${r.copied > 1 ? 's' : ''} depuis ${from.code}.${kept}`,
            );
          }
          this.loadPlans();
        },
        error: (e) => this.error.set(errorMessage(e)),
      });
  }

  protected toggle(unitId: string): void {
    this.opened.update((ids) => {
      const next = new Set(ids);
      if (!next.delete(unitId)) {
        next.add(unitId);
      }
      return next;
    });
  }

  protected isOpen(dialog: Dialog): boolean {
    return this.dialog() === dialog;
  }

  protected closeDialog(open: boolean): void {
    if (!open) {
      this.dialog.set(null);
    }
  }

  protected openUnit(u?: UnitRow): void {
    const plan = u ? this.plans().find((p) => p.id === u.planId) : undefined;
    this.unitForm = u
      ? {
          levelId: u.levelId,
          semesterNumber: plan?.semesterNumber ?? 1,
          code: u.code,
          name: u.name,
          coefficient: u.coefficient,
          credits: u.credits,
        }
      : emptyUnit();
    this.editId.set(u?.id ?? null);
    this.dialog.set('unit');
  }

  protected saveUnit(): void {
    const { code, name, coefficient, credits } = this.unitForm;
    const body = { code, name, coefficient, credits };
    const id = this.editId();
    const request = id
      ? this.api.put(`/pedagogie/units/${id}`, body)
      : this.api.post('/pedagogie/units', {
          studyLevelId: this.unitForm.levelId,
          semesterNumber: this.unitForm.semesterNumber,
          academicYearId: this.year.year()?.id,
          unit: body,
        });
    this.send(request, id ? 'Unité modifiée.' : 'Unité ajoutée.');
  }

  protected openSubject(unitId?: string, row?: PlanSubject): void {
    this.subjectForm = row ? subjectFormOf(unitId ?? '', row) : { ...emptySubject(), unitId: unitId ?? '' };
    this.unitFixed.set(!!unitId);
    this.editId.set(row?.id ?? null);
    this.dialog.set('subject');
  }

  protected editSubjectRow(row: UnitSubjectRow): void {
    this.openSubject(row.unitId, row.planSubject);
  }

  /** Puts the subject's default coefficient and credits in the form when it is chosen. */
  protected setSubject(subjectId: string): void {
    const subject = this.subjects().find((s) => s.id === subjectId);
    this.subjectForm.subjectId = subjectId;
    this.subjectForm.coefficient ??= subject?.defaultCoefficient ?? null;
    this.subjectForm.credits ??= subject?.defaultCredits ?? null;
    this.subjectForm.lectureHours ??= subject?.defaultHours ?? null;
  }

  /** The report-card label the unit's subject takes when none is typed (the subject's own, else its name). */
  protected subjectReportLabel(): string {
    const subject = this.subjects().find((s) => s.id === this.subjectForm.subjectId);
    return subject?.reportLabel || subject?.name.fr || 'Le libellé de la matière';
  }

  /** "+ Nouvelle matière" in the form: a subject made on the spot, then chosen. */
  protected readonly quickOpen = signal(false);
  protected quick = { code: '', name: '' };

  protected createQuickSubject(): void {
    const body = { code: this.quick.code.trim(), name: { fr: this.quick.name.trim(), en: null, ar: null } };
    this.api.post<Subject>('/pedagogie/subjects', body).subscribe({
      next: (subject) => {
        this.subjects.update((list) => [...list, subject].sort((a, b) => a.code.localeCompare(b.code)));
        this.setSubject(subject.id);
        this.quick = { code: '', name: '' };
        this.quickOpen.set(false);
        this.error.set(null);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected weightsInvalid(): boolean {
    const f = this.subjectForm;
    const total = (f.examWeight ?? 0) + (f.testWeight ?? 0) + f.others.reduce((sum, a) => sum + a.weightPercent, 0);
    return total !== 0 && total !== 100;
  }

  protected saveSubject(): void {
    const f = this.subjectForm;
    const assessments = [
      { assessmentType: 'EXAM', weightPercent: f.examWeight ?? 0 },
      { assessmentType: 'TEST', weightPercent: f.testWeight ?? 0 },
    ]
      .filter((a) => a.weightPercent > 0)
      .concat(f.others);
    const body = {
      subjectId: f.subjectId,
      coefficient: f.coefficient,
      credits: f.credits,
      lectureHours: f.lectureHours,
      tutorialHours: f.tutorialHours,
      labHours: f.labHours,
      projectHours: f.projectHours,
      assessments,
      eliminatoryMark: f.eliminatoryMark,
      deferred: f.deferred,
      deferredSemester: f.deferredSemester,
      optional: f.optional,
      reportOrder: f.reportOrder,
      reportLabel: f.reportLabel.trim() || null,
      optionalGroup: f.optionalGroup.trim() || null,
      noGrade: f.noGrade,
      internship: f.internship,
      maxStudents: f.maxStudents,
      excludedBeforeInternship: f.excludedBeforeInternship,
      ignoreIfNoGrade: f.ignoreIfNoGrade,
      hiddenInReport: f.hiddenInReport,
      rhythm: f.rhythm || null,
    };
    const id = this.editId();
    const request = id
      ? this.api.put(`/pedagogie/unit-subjects/${id}`, body)
      : this.api.post(`/pedagogie/units/${f.unitId}/subjects`, body);
    this.send(request, id ? 'Matière modifiée.' : "Matière ajoutée à l'unité.");
  }

  private send(request: ReturnType<ApiService['post']>, message: string): void {
    request.subscribe({
      next: () => {
        this.dialog.set(null);
        this.error.set(null);
        this.notice.set(message);
        this.loadPlans();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadPlans(): void {
    const academicYearId = this.year.year()?.id;
    if (academicYearId) {
      this.load<StudyPlan[]>('/pedagogie/study-plans', this.plans, { academicYearId });
    }
  }

  private load<T>(path: string, target: { set(value: T): void }, params?: Record<string, string>): void {
    this.api.get<T>(path, params).subscribe({
      next: (value) => target.set(value),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected unitActions(u: Parameters<typeof this.openUnit>[0] & { id: string; name: string }): (RowAction | null)[] {
    const ref = { type: 'TeachingUnit', id: u.id, what: `l’unité « ${u.name} »` };
    return [
      this.session.can('StudyPlan', 'WRITE')
        ? { kind: 'add', label: 'Ajouter une matière', run: () => this.openSubject(u.id) }
        : null,
      this.session.can('StudyPlan', 'WRITE') ? { kind: 'edit', run: () => this.openUnit(u) } : null,
      this.act.remove(ref, () => this.loadPlans()),
    ];
  }

  protected subjectActions(
    id: string,
    name: string,
    unitId: string,
    subject: Parameters<typeof this.openSubject>[1],
  ): (RowAction | null)[] {
    const ref = { type: 'StudyPlanSubject', id, what: `la matière « ${name} » de cette unité` };
    return [
      this.session.can('StudyPlan', 'WRITE') ? { kind: 'edit', run: () => this.openSubject(unitId, subject) } : null,
      this.act.remove(ref, () => this.loadPlans()),
    ];
  }

  protected rowActions(
    s: Parameters<typeof this.editSubjectRow>[0] & { id: string; subjectName: string },
  ): (RowAction | null)[] {
    const ref = { type: 'StudyPlanSubject', id: s.id, what: `la matière « ${s.subjectName} » de son unité` };
    return [
      this.session.can('StudyPlan', 'WRITE') ? { kind: 'edit', run: () => this.editSubjectRow(s) } : null,
      this.act.remove(ref, () => this.loadPlans()),
    ];
  }
}

const opt = (value: string, label: string) => ({ value, label });
const nameOf = (o: PathOption): string => (typeof o.name === 'string' ? o.name : (o.name.fr ?? o.code));

function emptyUnit() {
  return {
    levelId: '',
    semesterNumber: 1,
    code: '',
    name: '',
    coefficient: null as number | null,
    credits: null as number | null,
  };
}

function emptySubject() {
  return {
    unitId: '',
    subjectId: '',
    coefficient: null as number | null,
    credits: null as number | null,
    lectureHours: null as number | null,
    tutorialHours: null as number | null,
    labHours: null as number | null,
    projectHours: null as number | null,
    examWeight: null as number | null,
    testWeight: null as number | null,
    eliminatoryMark: null as number | null,
    deferred: false,
    deferredSemester: null as number | null,
    optional: false,
    reportOrder: null as number | null,
    reportLabel: '',
    optionalGroup: '',
    noGrade: false,
    internship: false,
    maxStudents: null as number | null,
    excludedBeforeInternship: false,
    ignoreIfNoGrade: false,
    hiddenInReport: false,
    rhythm: '',
    /** Weights of other kinds (devoir surveillé, oral...) set elsewhere, kept as they are. */
    others: [] as { assessmentType: string; weightPercent: number }[],
  };
}

function subjectFormOf(unitId: string, s: PlanSubject): ReturnType<typeof emptySubject> {
  const weight = (type: string) => s.assessments.find((a) => a.assessmentType === type)?.weightPercent ?? null;
  return {
    unitId,
    subjectId: s.subjectId,
    coefficient: s.coefficient,
    credits: s.credits,
    lectureHours: s.lectureHours,
    tutorialHours: s.tutorialHours,
    labHours: s.labHours,
    projectHours: s.projectHours ?? null,
    examWeight: weight('EXAM'),
    testWeight: weight('TEST'),
    eliminatoryMark: s.eliminatoryMark ?? null,
    deferred: s.deferred ?? false,
    deferredSemester: s.deferredSemester ?? null,
    optional: s.optional ?? false,
    reportOrder: s.reportOrder ?? null,
    reportLabel: s.reportLabel ?? '',
    optionalGroup: s.optionalGroup ?? '',
    noGrade: s.noGrade ?? false,
    internship: s.internship ?? false,
    maxStudents: s.maxStudents ?? null,
    excludedBeforeInternship: s.excludedBeforeInternship ?? false,
    ignoreIfNoGrade: s.ignoreIfNoGrade ?? false,
    hiddenInReport: s.hiddenInReport ?? false,
    rhythm: s.rhythm ?? '',
    others: s.assessments.filter((a) => a.assessmentType !== 'EXAM' && a.assessmentType !== 'TEST'),
  };
}

/** The rows under each label, in the order the labels first appear. */
function groupBy<T>(rows: T[], label: (row: T) => string): { label: string; rows: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    groups.set(label(row), [...(groups.get(label(row)) ?? []), row]);
  }
  return [...groups].map(([label, rows]) => ({ label, rows }));
}

function sumOf<T>(rows: T[], value: (row: T) => number | null): number {
  return rows.reduce((sum, row) => sum + (value(row) ?? 0), 0);
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count > 1 ? 's' : ''}`;
}
