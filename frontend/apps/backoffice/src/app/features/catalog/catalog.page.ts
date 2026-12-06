import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ASSESSMENT_TYPE, ApiService, SESSION_TYPE, SessionService, errorMessage, activeOnly } from '@edu/core';
import { ComboboxComponent, FilterBarComponent, FilterField, FilterValues, IconComponent, ModalComponent, applyFilters, optionsOf, RowAction, RowActionsComponent, EmptyStateComponent, toastSignal } from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import {
  Assignment,
  LevelOption,
  PLAN_STATUS,
  StudyPlan,
  Subject,
  TeacherOption,
  HourVolume,
  PlanSubject,
  hoursFor,
  planSubjectsOf,
  totalHours,
  weightsProblem,
  weightsText,
} from './catalog.model';
import { LineBar, LineRowComponent } from '../../shared/line-row.component';
import { RecordActions } from '../../shared/record-actions.service';

type Tab = 'plans' | 'subjects' | 'assignments';
type Dialog = 'plan' | 'subject' | 'assignment' | 'viewPlan' | 'hours';

/**
 * Plans d'étude et affectations: the subject catalogue, study plans with their weights, and who teaches what in each
 * class. Each tab shows only when the role may read it, so a teacher given the assignments right can hand a class's
 * subject to another teacher without seeing the rest.
 */
@Component({
  selector: 'edu-catalog-page',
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
  templateUrl: './catalog.page.html',
})
export class CatalogPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  protected readonly year = inject(CurrentYearService);

  protected readonly planStatus = PLAN_STATUS;
  protected readonly sessionTypes = SESSION_TYPE;
  protected readonly assessmentLabels = ASSESSMENT_TYPE;
  protected readonly weights = (assessments: { assessmentType: string; weightPercent: number }[]) =>
    weightsText(assessments, ASSESSMENT_TYPE);
  protected readonly canPlans = this.session.can('StudyPlan', 'READ');
  protected readonly canSubjects = this.session.can('Subject', 'READ');
  protected readonly canAssignments = this.session.can('TeachingAssignment', 'READ');
  /** Opens on the first tab the role may read (a teacher given only assignments lands on them). */
  protected readonly tab = signal<Tab>(this.canPlans ? 'plans' : this.canSubjects ? 'subjects' : 'assignments');
  protected readonly subjects = signal<Subject[]>([]);
  protected readonly plans = signal<StudyPlan[]>([]);
  protected readonly levels = signal<LevelOption[]>([]);
  protected readonly teachers = signal<TeacherOption[]>([]);
  protected readonly assignments = signal<Assignment[]>([]);
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');

  protected readonly dialog = signal<Dialog | null>(null);
  /** The plan shown in the "Plan d'étude" pop-up. */
  protected readonly viewedPlan = signal<StudyPlan | null>(null);

  protected readonly planFields = computed<FilterField[]>(() => [
    { key: 'code', label: 'Code' },
    {
      key: 'studyLevelId',
      label: 'Niveau',
      type: 'select',
      options: this.levels().map((l) => ({ value: l.id, label: l.code })),
    },
    { key: 'semesterNumber', label: 'Semestre', type: 'select', options: optionsOf({ 1: '1', 2: '2' }) },
    {
      key: 'status',
      label: 'Statut',
      type: 'select',
      options: Object.entries(PLAN_STATUS).map(([value, s]) => ({ value, label: s.label })),
    },
  ]);
  protected readonly planFilters = signal<FilterValues>({});
  protected readonly shownPlans = computed(() => applyFilters(this.plans(), this.planFields(), this.planFilters()));
  protected readonly subjectFields: FilterField[] = [
    { key: 'code', label: 'Code' },
    { key: 'name', label: 'Matière' },
    { key: 'defaultCoefficient', label: 'Coefficient' },
    { key: 'defaultCredits', label: 'Crédits' },
  ];
  protected readonly subjectFilters = signal<FilterValues>({});
  protected readonly shownSubjects = computed(() =>
    applyFilters(this.subjects(), this.subjectFields, this.subjectFilters()),
  );
  protected readonly assignmentFields: FilterField[] = [
    { key: 'subjectName', label: 'Matière' },
    { key: 'subjectCode', label: 'Code' },
    { key: 'sessionType', label: 'Type', type: 'select', options: optionsOf(SESSION_TYPE) },
    { key: 'plannedHours', label: 'Heures' },
    { key: 'teacherName', label: 'Enseignant' },
  ];
  protected readonly assignmentFilters = signal<FilterValues>({});
  protected readonly shownAssignments = computed(() =>
    applyFilters(this.assignments(), this.assignmentFields, this.assignmentFilters()),
  );

  protected assignmentCells(a: Assignment): [string, string | null][] {
    const v = this.volumes()[a.id];
    const hours = (n: number | null | undefined) => (n === null || n === undefined ? null : `${hoursText(n)} h`);
    return [
      ['Prévues', hours(a.plannedHours)],
      ['Planifiées', hours(v?.scheduledHours)],
      ['Reste', hours(v?.remainingHours)],
    ];
  }

  protected doneBar(a: Assignment): LineBar | null {
    const v = this.volumes()[a.id];
    if (!v) {
      return null;
    }
    const of = a.plannedHours ? ` sur ${hoursText(a.plannedHours)} h` : '';
    const cancelled = v.cancelledHours > 0 ? `, ${hoursText(v.cancelledHours)} h annulées` : '';
    return {
      parts: [Math.min(v.doneHours, a.plannedHours || v.doneHours)],
      total: a.plannedHours || v.doneHours || 1,
      text: `Réalisées : ${hoursText(v.doneHours)} h${of}${cancelled}`,
    };
  }

  protected readonly total = totalHours;
  protected readonly canEditPlans = this.session.can('StudyPlan', 'WRITE');
  /** Hour volume of each assignment of the chosen class, by assignment id. */
  protected readonly volumes = signal<Record<string, HourVolume>>({});
  /** The plan subject whose hours are open in the "Volume horaire" pop-up. */
  protected readonly editingHours = signal<PlanSubject | null>(null);
  protected hours = { lectureHours: 0, tutorialHours: 0, labHours: 0, projectHours: 0 };

  protected readonly levelCode = computed(() => {
    const codes: Record<string, string> = {};
    this.levels().forEach((l) => (codes[l.id] = l.code));
    return codes;
  });
  /** Subjects of the plans of the chosen class's level, for a new assignment. */
  protected readonly classPlanSubjects = computed(() => {
    const schoolClass = this.year.classes().find((c) => c.id === this.classId());
    return planSubjectsOf(this.plans().filter((p) => p.studyLevelId === schoolClass?.studyLevelId));
  });

  protected readonly classId = signal('');
  protected newSubject = { code: '', name: '', defaultCoefficient: 1, defaultCredits: 2 };
  protected newPlan = {
    code: '',
    studyLevelId: '',
    semesterNumber: 1,
    unitCode: '',
    unitName: '',
    subjectIds: [] as string[],
    examWeight: 60,
    testWeight: 40,
    lectureHours: 21,
    tutorialHours: 0,
    labHours: 0,
  };
  protected newAssignment = { studyPlanSubjectId: '', sessionType: 'LECTURE', plannedHours: 21, teacherId: '' };

  constructor() {
    this.year.load();
    // Another year chosen in the top bar: a class of the year left is no longer offered.
    effect(() => {
      const classes = this.year.classes();
      const classId = untracked(this.classId);
      if (classes.length > 0 && classId && !classes.some((c) => c.id === classId)) {
        untracked(() => this.selectClass(''));
      }
    });
    // Each academic year has its own study plans: they follow the year chosen in the top bar.
    effect(() => {
      if (this.year.year() && this.canPlans) {
        untracked(() => this.loadPlans());
      }
    });
    if (this.canSubjects) {
      this.loadSubjects();
    }
    if (this.session.can('StudyLevel', 'READ')) {
      this.api.get<LevelOption[]>('/parametrage/study-levels').subscribe({
        next: (list) => this.levels.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
    if (this.session.can('Teacher', 'READ')) {
      this.api.get<TeacherOption[]>('/pedagogie/teachers').subscribe({
        next: (list) => this.teachers.set(activeOnly(list)),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  protected isOpen(dialog: Dialog): boolean {
    return this.dialog() === dialog;
  }

  protected closeDialog(open: boolean): void {
    if (!open) {
      this.dialog.set(null);
    }
  }

  protected viewPlan(plan: StudyPlan): void {
    this.viewedPlan.set(plan);
    this.dialog.set('viewPlan');
  }

  /** Number of subjects in a plan, all units together. */
  protected subjectCount(plan: StudyPlan): number {
    return plan.units.reduce((sum, unit) => sum + unit.subjects.length, 0);
  }

  protected teacherLabel(t: TeacherOption): string {
    return `${(t.person.lastName ?? '').toUpperCase()} ${t.person.firstName ?? ''}`.trim();
  }

  protected createSubject(): void {
    const s = this.newSubject;
    const body = {
      code: s.code.trim(),
      name: { fr: s.name.trim() },
      defaultCoefficient: s.defaultCoefficient,
      defaultCredits: s.defaultCredits,
    };
    this.api.post('/pedagogie/subjects', body).subscribe({
      next: () => {
        this.newSubject = { code: '', name: '', defaultCoefficient: 1, defaultCredits: 2 };
        this.dialog.set(null);
        this.done('Matière ajoutée au catalogue.');
        this.loadSubjects();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected toggleSubject(id: string, checked: boolean): void {
    const ids = this.newPlan.subjectIds.filter((x) => x !== id);
    this.newPlan.subjectIds = checked ? [...ids, id] : ids;
  }

  protected createPlan(): void {
    const p = this.newPlan;
    const problem = weightsProblem(p.examWeight, p.testWeight);
    if (problem) {
      this.error.set(problem);
      return;
    }
    const assessments = [
      { assessmentType: 'EXAM', weightPercent: p.examWeight },
      { assessmentType: 'TEST', weightPercent: p.testWeight },
    ].filter((a) => a.weightPercent > 0);
    const body = {
      code: p.code.trim(),
      studyLevelId: p.studyLevelId,
      semesterNumber: p.semesterNumber,
      academicYearId: this.year.year()?.id,
      units: [
        {
          code: p.unitCode.trim(),
          name: { fr: p.unitName.trim() },
          subjects: p.subjectIds.map((subjectId) => ({
            subjectId,
            lectureHours: p.lectureHours || null,
            tutorialHours: p.tutorialHours || null,
            labHours: p.labHours || null,
            assessments,
          })),
        },
      ],
    };
    this.api.post('/pedagogie/study-plans', body).subscribe({
      next: () => {
        this.newPlan = {
          code: '',
          studyLevelId: '',
          semesterNumber: 1,
          unitCode: '',
          unitName: '',
          subjectIds: [],
          examWeight: 60,
          testWeight: 40,
          lectureHours: 21,
          tutorialHours: 0,
          labHours: 0,
        };
        this.dialog.set(null);
        this.done("Plan d'étude créé en brouillon.");
        this.loadPlans();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected setStatus(plan: StudyPlan, status: 'ACTIVE' | 'ARCHIVED'): void {
    this.api.put(`/pedagogie/study-plans/${plan.id}/status`, { status }).subscribe({
      next: () => {
        this.done(status === 'ACTIVE' ? 'Plan activé.' : 'Plan archivé.');
        this.loadPlans();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected startHours(subject: PlanSubject): void {
    this.editingHours.set(subject);
    this.hours = {
      lectureHours: subject.lectureHours ?? 0,
      tutorialHours: subject.tutorialHours ?? 0,
      labHours: subject.labHours ?? 0,
      projectHours: subject.projectHours ?? 0,
    };
    this.dialog.set('hours');
  }

  protected saveHours(): void {
    const plan = this.viewedPlan();
    const subject = this.editingHours();
    if (!plan || !subject) {
      return;
    }
    const h = this.hours;
    const body = {
      lectureHours: h.lectureHours || null,
      tutorialHours: h.tutorialHours || null,
      labHours: h.labHours || null,
      projectHours: h.projectHours || null,
    };
    this.api.put<StudyPlan>(`/pedagogie/study-plans/${plan.id}/subjects/${subject.id}/hours`, body).subscribe({
      next: (saved) => {
        this.viewedPlan.set(saved);
        this.plans.update((list) => list.map((p) => (p.id === saved.id ? saved : p)));
        this.dialog.set('viewPlan');
        this.done(`Volume horaire de ${subject.subjectName.fr} enregistré.`);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  /** Choosing the plan subject or the type fills in its planned hours from the plan (cours, TD or TP). */
  protected suggestHours(): void {
    const item = this.classPlanSubjects().find((i) => i.subject.id === this.newAssignment.studyPlanSubjectId);
    const planned = item ? hoursFor(item.subject, this.newAssignment.sessionType) : null;
    if (planned) {
      this.newAssignment.plannedHours = planned;
    }
  }

  protected selectClass(classId: string): void {
    this.classId.set(classId);
    this.loadAssignments();
  }

  protected changeTeacher(assignment: Assignment, teacherId: string): void {
    this.api.put(`/pedagogie/assignments/${assignment.id}/teacher`, { teacherId: teacherId || null }).subscribe({
      next: () => {
        this.done('Enseignant modifié.');
        this.loadAssignments();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected createAssignment(): void {
    const a = this.newAssignment;
    const body = { ...a, schoolClassId: this.classId(), teacherId: a.teacherId || null };
    this.api.post('/pedagogie/assignments', body).subscribe({
      next: () => {
        this.newAssignment = { studyPlanSubjectId: '', sessionType: 'LECTURE', plannedHours: 21, teacherId: '' };
        this.dialog.set(null);
        this.done('Matière affectée à la classe.');
        this.loadAssignments();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private done(message: string): void {
    this.error.set(null);
    this.notice.set(message);
  }

  private loadSubjects(): void {
    this.api.get<Subject[]>('/pedagogie/subjects').subscribe({
      next: (list) => this.subjects.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadPlans(): void {
    const academicYearId = this.year.year()?.id;
    if (!academicYearId) {
      return;
    }
    this.api.get<StudyPlan[]>('/pedagogie/study-plans', { academicYearId }).subscribe({
      next: (list) => this.plans.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadAssignments(): void {
    if (!this.classId()) {
      return;
    }
    this.api.get<Assignment[]>('/pedagogie/assignments', { schoolClassId: this.classId() }).subscribe({
      next: (list) => this.assignments.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
    if (this.session.can('SessionOccurrence', 'READ') || this.session.can('TeachingAssignment', 'READ')) {
      this.api.get<HourVolume[]>('/emploidutemps/hour-volumes', { schoolClassId: this.classId() }).subscribe({
        next: (list) => this.volumes.set(Object.fromEntries(list.map((v) => [v.teachingAssignmentId, v]))),
        error: () => this.volumes.set({}),
      });
    }
  }

  protected planActions(plan: StudyPlan): (RowAction | null)[] {
    const ref = { type: 'StudyPlan', id: plan.id, what: `le plan d’étude « ${plan.code} »` };
    const done = () => this.loadPlans();
    const set = (status: string) => () => this.api.put(`/pedagogie/study-plans/${plan.id}/status`, { status });
    return [
      { kind: 'view', run: () => this.viewPlan(plan) },
      plan.status === 'ACTIVE'
        ? this.act.call(ref, 'deactivate', set('ARCHIVED'), done, { confirm: `Désactiver ${ref.what} ?` })
        : this.act.call(ref, 'activate', set('ACTIVE'), done),
      this.act.remove(ref, done),
    ];
  }

  protected subjectActions(s: Subject): (RowAction | null)[] {
    const ref = { type: 'Subject', id: s.id, what: `la matière « ${s.code} »` };
    return [this.act.remove(ref, () => this.subjects.update((list) => list.filter((x) => x.id !== s.id)))];
  }

  protected assignmentActions(a: Assignment): (RowAction | null)[] {
    const ref = { type: 'TeachingAssignment', id: a.id, what: `l’affectation « ${a.subjectCode} »` };
    return [this.act.remove(ref, () => this.assignments.update((list) => list.filter((x) => x.id !== a.id)))];
  }
}

/** "31,5" */
function hoursText(hours: number): string {
  return hours.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
}
