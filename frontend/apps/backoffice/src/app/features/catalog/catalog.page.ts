import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ASSESSMENT_TYPE, ApiService, SESSION_TYPE, SessionService, errorMessage } from '@edu/core';
import { CurrentYearService } from '../../core/current-year.service';
import {
  Assignment,
  LevelOption,
  PLAN_STATUS,
  StudyPlan,
  Subject,
  TeacherOption,
  planSubjectsOf,
  weightsProblem,
  weightsText,
} from './catalog.model';

type Tab = 'plans' | 'subjects' | 'assignments';

/**
 * Plans d'étude et affectations: the subject catalogue, study plans with their weights, and who teaches what in each
 * class. Each tab shows only when the role may read it, so a teacher given the assignments right can hand a class's
 * subject to another teacher without seeing the rest.
 */
@Component({
  selector: 'edu-catalog-page',
  imports: [FormsModule],
  templateUrl: './catalog.page.html',
})
export class CatalogPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);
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
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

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
  };
  protected newAssignment = { studyPlanSubjectId: '', sessionType: 'LECTURE', plannedHours: 21, teacherId: '' };

  constructor() {
    this.year.load();
    if (this.canSubjects) {
      this.loadSubjects();
    }
    if (this.canPlans) {
      this.loadPlans();
    }
    if (this.session.can('StudyLevel', 'READ')) {
      this.api.get<LevelOption[]>('/parametrage/study-levels').subscribe({
        next: (list) => this.levels.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
    if (this.session.can('Teacher', 'READ')) {
      this.api.get<TeacherOption[]>('/pedagogie/teachers').subscribe({
        next: (list) => this.teachers.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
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
      units: [
        {
          code: p.unitCode.trim(),
          name: { fr: p.unitName.trim() },
          subjects: p.subjectIds.map((subjectId) => ({ subjectId, lectureHours: 21, assessments })),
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
        };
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
    this.api.get<StudyPlan[]>('/pedagogie/study-plans').subscribe({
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
  }
}
