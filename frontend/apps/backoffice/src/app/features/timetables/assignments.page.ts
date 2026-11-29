import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, LocalizedText, SESSION_TYPE, SessionService, errorMessage } from '@edu/core';
import {
  ComboboxComponent,
  FilterBarComponent,
  FilterField,
  FilterValues,
  ModalComponent,
  applyFilters,
  optionsOf,
  RowAction,
  RowActionsComponent,
  EmptyStateComponent,
} from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import { TeacherOption } from './timetables.model';
import { RecordActions } from '../../shared/record-actions.service';

/** GET /api/pedagogie/assignments?academicYearId=…: who teaches what to which class. */
interface Assignment {
  id: string;
  subjectId: string;
  subjectCode: string;
  subjectName: LocalizedText;
  schoolClassId: string;
  sessionType: string;
  plannedHours: number | null;
  teacherId: string | null;
  teacherName: string | null;
  semesterNumber: number | null;
}

interface Level {
  id: string;
  code: string;
  name: LocalizedText;
  programId: string;
  specializationId: string | null;
}

interface Named {
  id: string;
  code: string;
  name: LocalizedText | string;
  diplomaId?: string | null;
}

/** Affectations enseignants/classes of the year: filter on every attribute, change the teacher of a line. */
@Component({
  selector: 'edu-assignments-page',
  imports: [
    EmptyStateComponent,
    RowActionsComponent,
    ComboboxComponent,
    FilterBarComponent,
    FormsModule,
    ModalComponent,
    RouterLink,
  ],
  templateUrl: './assignments.page.html',
})
export class AssignmentsPage {
  protected readonly session = inject(SessionService);
  protected readonly year = inject(CurrentYearService);
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);

  protected readonly sessionTypes = SESSION_TYPE;
  private readonly assignments = signal<Assignment[] | null>(null);
  protected readonly teachers = signal<TeacherOption[]>([]);
  private readonly levels = signal<Level[]>([]);
  private readonly programs = signal<Named[]>([]);
  private readonly specializations = signal<Named[]>([]);
  private readonly diplomas = signal<Named[]>([]);
  protected readonly filters = signal<FilterValues>({});
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  /** The line whose teacher is being changed. */
  protected readonly editing = signal<{ id: string; label: string } | null>(null);
  protected editTeacherId = '';

  protected readonly fields = computed<FilterField[]>(() => {
    const subjects = new Map((this.assignments() ?? []).map((a) => [a.subjectId, a.subjectName.fr ?? a.subjectCode]));
    return [
      {
        key: 'schoolClassId',
        label: 'Classe',
        type: 'select',
        options: this.year.classes().map((c) => opt(c.id, c.code)),
      },
      {
        key: 'teacherId',
        label: 'Enseignant',
        type: 'select',
        options: this.teachers().map((t) => opt(t.id, this.teacherName(t))),
      },
      { key: 'diplomaId', label: 'Diplôme', type: 'select', options: this.diplomas().map((d) => opt(d.id, nameOf(d))) },
      { key: 'programId', label: 'Filière', type: 'select', options: this.programs().map((p) => opt(p.id, nameOf(p))) },
      {
        key: 'specializationId',
        label: 'Spécialité',
        type: 'select',
        options: this.specializations().map((s) => opt(s.id, nameOf(s))),
      },
      { key: 'levelId', label: 'Niveau', type: 'select', options: this.levels().map((l) => opt(l.id, nameOf(l))) },
      { key: 'sessionType', label: 'Type séance', type: 'select', options: optionsOf(SESSION_TYPE) },
      {
        key: 'subjectId',
        label: 'Matière',
        type: 'select',
        options: [...subjects.entries()].map(([value, label]) => opt(value, label)),
      },
      {
        key: 'semester',
        label: 'Période',
        type: 'select',
        options: [1, 2].map((n) => opt(`Semestre ${n}`, `Semestre ${n}`)),
      },
    ];
  });

  /** Each assignment with its class code and the path of the class's level. */
  protected readonly rows = computed(() => {
    const classes = new Map(this.year.classes().map((c) => [c.id, c]));
    const levels = new Map(this.levels().map((l) => [l.id, l]));
    const programs = new Map(this.programs().map((p) => [p.id, p]));
    return (this.assignments() ?? [])
      .map((a) => {
        const c = classes.get(a.schoolClassId);
        const level = c ? levels.get(c.studyLevelId) : undefined;
        return {
          ...a,
          classCode: c?.code ?? '—',
          levelId: c?.studyLevelId ?? '',
          programId: level?.programId ?? '',
          specializationId: level?.specializationId ?? '',
          diplomaId: (level && programs.get(level.programId)?.diplomaId) ?? '',
          semester: a.semesterNumber ? `Semestre ${a.semesterNumber}` : '',
          subject: a.subjectName.fr ?? a.subjectCode,
        };
      })
      .sort((x, y) => x.classCode.localeCompare(y.classCode) || x.subject.localeCompare(y.subject));
  });
  protected readonly shown = computed(() => applyFilters(this.rows(), this.fields(), this.filters()));
  protected readonly loading = computed(() => this.assignments() === null);

  constructor() {
    this.year.load();
    this.load<TeacherOption[]>('/pedagogie/teachers', this.teachers);
    this.load<Level[]>('/parametrage/study-levels', this.levels);
    this.load<Named[]>('/parametrage/programs', this.programs);
    this.load<Named[]>('/parametrage/specializations', this.specializations);
    this.load<Named[]>('/parametrage/diplomas', this.diplomas);
    // The assignments of the year chosen in the top bar, again when it changes.
    effect(() => {
      const id = this.year.year()?.id;
      if (id) {
        untracked(() => {
          this.assignments.set(null);
          this.load<Assignment[]>('/pedagogie/assignments', this.assignments, { academicYearId: id });
        });
      }
    });
  }

  protected teacherName(t: TeacherOption): string {
    return `${(t.person.lastName ?? '').toUpperCase()} ${t.person.firstName ?? ''}`.trim();
  }

  protected startEdit(row: { id: string; classCode: string; subject: string; teacherId: string | null }): void {
    this.editTeacherId = row.teacherId ?? '';
    this.editing.set({ id: row.id, label: `${row.subject} · ${row.classCode}` });
  }

  protected closeEdit(open: boolean): void {
    if (!open) {
      this.editing.set(null);
    }
  }

  protected saveTeacher(): void {
    const line = this.editing();
    if (!line) {
      return;
    }
    this.api
      .put<Assignment>(`/pedagogie/assignments/${line.id}/teacher`, { teacherId: this.editTeacherId || null })
      .subscribe({
        next: (updated) => {
          this.assignments.update((list) => (list ?? []).map((a) => (a.id === updated.id ? { ...a, ...updated } : a)));
          this.editing.set(null);
          this.error.set(null);
          this.notice.set('Enseignant de l’affectation modifié.');
        },
        error: (e) => this.error.set(errorMessage(e)),
      });
  }

  private load<T>(path: string, target: { set(value: T): void }, params?: Record<string, string>): void {
    this.api.get<T>(path, params).subscribe({
      next: (value) => target.set(value),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected assignmentActions(a: ReturnType<typeof this.shown>[number]): (RowAction | null)[] {
    const ref = { type: 'TeachingAssignment', id: a.id, what: `l’affectation « ${a.subject} »` };
    return [
      this.session.can('TeachingAssignment', 'WRITE')
        ? { kind: 'edit', label: "Changer l'enseignant", run: () => this.startEdit(a) }
        : null,
      this.act.remove(ref, () => this.assignments.update((list) => (list ?? []).filter((x) => x.id !== a.id))),
    ];
  }
}

const opt = (value: string, label: string) => ({ value, label });
const nameOf = (o: { code: string; name: LocalizedText | string }): string =>
  typeof o.name === 'string' ? o.name : (o.name.fr ?? o.code);
