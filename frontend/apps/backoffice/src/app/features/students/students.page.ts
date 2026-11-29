import { UpperCasePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  ApiService,
  PageResponse,
  SchoolClass,
  STUDENT_STATUS,
  SessionService,
  Student,
  StudentStatus,
  errorMessage,
} from '@edu/core';
import {
  RecordViewsComponent,
  RecordCard,
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  ModalComponent,
  applyFilters,
  optionsOf,
  toneOf,
  RowAction,
  RowActionsComponent,
} from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import {
  StudentFormComponent,
  studentBody,
  studentDraft,
  studentDraftValid,
} from '../../shared/student-form.component';
import { day, toneOfBadge } from '../../shared/record-text';
import { RecordActions } from '../../shared/record-actions.service';

/** Colour of the status badge. */
const STATUS_TONE: Record<StudentStatus, string> = {
  ACTIVE: 'badge-success',
  SUSPENDED: 'badge-warning',
  EXCLUDED: 'badge-danger',
  GRADUATED: 'badge-info',
  WITHDRAWN: '',
};
/** A student with the class of their enrollment this year and their identity number, as the table shows them. */
type StudentRow = Student & { classCode: string; idNumber: string };

/** Rows per page of the table. */
const PAGE_SIZE = 20;
/** The most the API sends per request. */
const API_PAGE = 100;

/**
 * Students: every student loaded once, filtered on any column (search, matricule, name, e-mail, birth date, status)
 * and shown 20 per page; a new student is created in a pop-up.
 * shortcut: loads the whole list page by page, fine for a few thousand students; past that, filter on the server.
 */
@Component({
  selector: 'edu-students-page',
  imports: [
    RowActionsComponent,
    RecordViewsComponent,
    FormsModule,
    RouterLink,
    IconComponent,
    ModalComponent,
    FilterBarComponent,
    UpperCasePipe,
    StudentFormComponent,
  ],
  templateUrl: './students.page.html',
})
export class StudentsPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  private readonly router = inject(Router);
  private readonly workingYear = inject(CurrentYearService);

  protected readonly statuses = STUDENT_STATUS;
  protected readonly statusTone = STATUS_TONE;
  protected readonly tone = toneOf;
  protected readonly filterFields: FilterField[] = [
    { key: 'matricule', label: 'Matricule' },
    { key: 'person.lastName', label: 'Nom' },
    { key: 'person.firstName', label: 'Prénom' },
    { key: 'person.email', label: 'E-mail' },
    { key: 'classCode', label: 'Classe' },
    { key: 'idNumber', label: 'N° pièce ident.' },
    { key: 'person.birthDate', label: 'Date de naissance', type: 'date' },
    { key: 'status', label: 'Statut', type: 'select', options: optionsOf(STUDENT_STATUS) },
  ];
  protected readonly filters = signal<FilterValues>({});

  /** Null while loading, so the table shows grey rows. */
  protected readonly students = signal<Student[] | null>(null);
  /** Class code by student, from this year's enrollments. */
  private readonly classOf = signal<Record<string, string>>({});
  protected readonly rows = computed<StudentRow[]>(() =>
    (this.students() ?? []).map((s) => ({
      ...s,
      classCode: this.classOf()[s.id] ?? '',
      idNumber: s.person.nationalIdNumber ?? s.person.passportNumber ?? '',
    })),
  );
  protected readonly shown = computed(() => applyFilters(this.rows(), this.filterFields, this.filters()));
  protected readonly card = (s: ReturnType<typeof this.shown>[number]): RecordCard => ({
    title: `${s.person.lastName?.toUpperCase() ?? ''} ${s.person.firstName ?? ''}`.trim(),
    subtitle: s.person.email ?? s.matricule,
    status: { label: STUDENT_STATUS[s.status], tone: toneOfBadge(STATUS_TONE[s.status]) },
    link: ['/apprenants', s.id],
    facts: [
      ['Matricule', s.matricule],
      ['Classe', s.classCode],
      ['Mobile', s.person.mobile],
      ['N° pièce ident.', s.idNumber],
      ['Né(e) le', day(s.person.birthDate)],
      ['Lieu de naissance', s.person.birthPlace],
      ['Nationalité', s.person.nationality],
      ['Ville', s.person.address?.city],
      ["Date d'admission", day(s.admissionDate)],
    ],
  });
  protected readonly pageIndex = signal(0);
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.shown().length / PAGE_SIZE)));
  protected readonly pageRows = computed(() =>
    this.shown().slice(this.pageIndex() * PAGE_SIZE, (this.pageIndex() + 1) * PAGE_SIZE),
  );
  protected readonly pageSize = PAGE_SIZE;

  protected readonly creating = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly createError = signal<string | null>(null);
  protected editId: string | null = null;
  private edited: Student | null = null;
  /** The student whose status is being changed. */
  protected readonly statusOf = signal<Student | null>(null);
  protected readonly statusOptions = optionsOf(STUDENT_STATUS);
  protected newStudent = studentDraft();
  protected readonly draftValid = studentDraftValid;

  constructor() {
    // A new filter starts again from the first page.
    effect(() => {
      this.filters();
      this.pageIndex.set(0);
    });
    this.load();
    // The class of each student in the year chosen in the top bar, again when it changes.
    this.workingYear.load();
    effect(() => {
      if (this.workingYear.year()) {
        untracked(() => this.loadClasses());
      }
    });
  }

  /** Two letters for the circle: first letter of the first name and of the last name. */
  protected initials(student: Student): string {
    return ((student.person.firstName?.[0] ?? '') + (student.person.lastName?.[0] ?? '')).toUpperCase();
  }

  protected startCreate(student?: Student): void {
    this.editId = student?.id ?? null;
    this.edited = student ?? null;
    this.newStudent = studentDraft(student);
    this.createError.set(null);
    this.creating.set(true);
  }

  protected create(): void {
    const body = studentBody(this.newStudent, this.edited ?? undefined);
    if (this.editId) {
      this.api.put<Student>(`/scolarite/students/${this.editId}`, body).subscribe({
        next: () => {
          this.creating.set(false);
          this.load();
        },
        error: (e) => this.createError.set(errorMessage(e)),
      });
      return;
    }
    this.api.post<Student>('/scolarite/students', body).subscribe({
      next: (student) => void this.router.navigate(['/apprenants', student.id]),
      error: (e) => this.createError.set(errorMessage(e)),
    });
  }

  protected saveStatus(student: Student, status: StudentStatus): void {
    this.api.put(`/scolarite/students/${student.id}/status`, { status }).subscribe({
      next: () => {
        this.statusOf.set(null);
        this.act.say('Statut enregistré.');
        this.load();
      },
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  /** The class of each student in the chosen year: its classes and enrollments. */
  private loadClasses(): void {
    const year = this.workingYear.year();
    if (year) {
      this.api.get<SchoolClass[]>('/parametrage/school-classes', { academicYearId: year.id }).subscribe((classes) => {
        const code = Object.fromEntries(classes.map((c) => [c.id, c.code]));
        this.api
          .get<{ studentId: string; schoolClassId: string | null }[]>('/scolarite/enrollments', {
            academicYearId: year.id,
          })
          .subscribe((list) =>
            this.classOf.set(
              Object.fromEntries(list.map((e) => [e.studentId, e.schoolClassId ? (code[e.schoolClassId] ?? '') : ''])),
            ),
          );
      });
    }
  }

  private load(page = 0, loaded: Student[] = []): void {
    this.api.get<PageResponse<Student>>('/scolarite/students', { page, size: API_PAGE }).subscribe({
      next: (result) => {
        const all = [...loaded, ...result.content];
        if (page + 1 < result.totalPages) {
          this.load(page + 1, all);
        } else {
          this.students.set(all);
          this.error.set(null);
        }
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected studentActions(s: Student): (RowAction | null)[] {
    const name = `${s.person.firstName ?? ''} ${s.person.lastName ?? ''}`.trim();
    const ref = { type: 'Student', id: s.id, what: `l’étudiant ${name}` };
    const set = (status: StudentStatus) => () => this.api.put(`/scolarite/students/${s.id}/status`, { status });
    const done = () => this.load();
    return [
      { kind: 'view', label: 'Ouvrir la fiche', link: ['/apprenants', s.id] },
      this.act.edit(ref, () => this.startCreate(s)),
      s.status === 'ACTIVE'
        ? this.act.call(ref, 'deactivate', set('SUSPENDED'), done, {
            label: 'Suspendre',
            confirm: `Suspendre ${ref.what} ?`,
          })
        : this.act.call(ref, 'activate', set('ACTIVE'), done),
      this.session.can('Student', 'WRITE')
        ? { kind: 'move', label: 'Changer le statut', run: () => this.statusOf.set(s) }
        : null,
      this.act.remove(ref, done),
    ];
  }
}
