import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  ApiService,
  EMPLOYMENT_TYPE,
  SessionService,
  errorMessage,
  shortTime,
  LiveService,
  activeOnly,
} from '@edu/core';
import { RowAction, RowActionsComponent, RecordActionsDirective, RecordViewsComponent, RecordCard, ComboboxComponent, FilterBarComponent, FilterField, FilterValues, IconComponent, ModalComponent, applyFilters, optionsOf, toastSignal } from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import { MakeUpRequest, Teacher, TeacherGrade, Workload, workloadText } from './teaching.model';
import { RecordActions } from '../../shared/record-actions.service';
import { day, hour } from '../../shared/record-text';

/** Pédagogie: the teachers (add one, see their workload) and the make-up sessions waiting for a decision. */
@Component({
  selector: 'edu-teaching-page',
  imports: [
    RowActionsComponent,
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
  templateUrl: './teaching.page.html',
})
export class TeachingPage {
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  private readonly session = inject(SessionService);
  private readonly year = inject(CurrentYearService);

  protected readonly employment = EMPLOYMENT_TYPE;
  protected readonly workloadText = workloadText;
  protected readonly canDecide = this.session.can('MakeUpRequest', 'WRITE');
  protected readonly canCreate = this.session.can('Teacher', 'CREATE');
  protected readonly canSeeWorkload = this.session.can('TeacherWorkload', 'READ');
  protected readonly time = shortTime;
  protected readonly teachers = signal<Teacher[]>([]);
  protected readonly grades = signal<TeacherGrade[]>([]);
  protected readonly departments = signal<{ id: string; code: string; name: string }[]>([]);
  protected readonly workloads = signal<Record<string, Workload>>({});
  protected readonly makeUps = signal<MakeUpRequest[]>([]);
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');

  protected readonly makeUpFields: FilterField[] = [
    { key: 'teacherName', label: 'Enseignant' },
    { key: 'subjectName', label: 'Matière' },
    { key: 'requestedDate', label: 'Date demandée', type: 'date' },
    { key: 'reason', label: 'Motif' },
  ];
  protected readonly makeUpFilters = signal<FilterValues>({});
  protected readonly shownMakeUps = computed(() =>
    applyFilters(this.makeUps(), this.makeUpFields, this.makeUpFilters()),
  );
  protected readonly makeUpCard = (r: ReturnType<typeof this.shownMakeUps>[number]): RecordCard => ({
    title: r.teacherName ?? '—',
    subtitle: r.subjectName.fr,
    facts: [
      ['Le', day(r.requestedDate)],
      ['De', hour(r.startTime)],
      ['À', hour(r.endTime)],
      ['Motif', r.reason],
    ],
  });
  protected readonly teacherFields: FilterField[] = [
    { key: 'person.lastName', label: 'Nom' },
    { key: 'person.firstName', label: 'Prénom' },
    { key: 'employeeNumber', label: 'Matricule' },
    { key: 'grade', label: 'Grade' },
    { key: 'employmentType', label: 'Contrat', type: 'select', options: optionsOf(EMPLOYMENT_TYPE) },
    { key: 'statutoryHours', label: 'Heures statutaires' },
  ];
  protected readonly teacherFilters = signal<FilterValues>({});
  protected readonly shownTeachers = computed(() =>
    applyFilters(this.teachers(), this.teacherFields, this.teacherFilters()),
  );
  protected readonly teacherCard = (t: ReturnType<typeof this.shownTeachers>[number]): RecordCard => ({
    title: `${t.person.lastName?.toUpperCase() ?? ''} ${t.person.firstName ?? ''}`.trim(),
    subtitle: t.grade.fr,
    measure: t.statutoryHours === null ? null : { value: t.statutoryHours, text: `${t.statutoryHours} h` },
    status: this.workloads()[t.id]?.overloaded ? { label: 'Surcharge', tone: 'warning' } : null,
    facts: [
      ['E-mail', t.person.email],
      ['Matricule', t.employeeNumber],
      ['Statut', this.statusOf(t)],
      ['Heures statutaires', t.statutoryHours],
      ['Charge', this.workloads()[t.id] ? workloadText(this.workloads()[t.id]) : null],
    ],
  });
  protected readonly creating = signal(false);

  /** A grade chosen in the form: its rates, students to supervise and hours fill the teacher's (still editable). */
  protected chooseGrade(code: string): void {
    this.newTeacher.gradeCode = code;
    const g = this.grades().find((grade) => grade.code === code);
    if (g) {
      this.newTeacher = {
        ...this.newTeacher,
        hourlyRate: g.hourlyRate,
        eveningHourlyRate: g.eveningHourlyRate,
        supervisionRate: g.supervisionRate,
        studentsToSupervise: g.studentsToSupervise,
        semesterHours: g.semesterHours,
      };
    }
  }

  protected editId: string | null = null;
  private edited: Teacher | null = null;
  protected newTeacher = {
    firstName: '',
    lastName: '',
    email: '',
    mobile: '',
    employeeNumber: '',
    gradeCode: '',
    employmentType: 'PERMANENT',
    hourlyRate: null as number | null,
    eveningHourlyRate: null as number | null,
    supervisionRate: null as number | null,
    studentsToSupervise: null as number | null,
    semesterHours: null as number | null,
    statutoryHours: 192 as number | null,
    maxWeeklyHours: 18 as number | null,
    permanentSince: null as string | null,
    departmentId: '',
  };

  /** A vacataire turned permanent: his contract starts on a Monday, his work before it stays paid as a vacataire's. */
  protected turnsPermanent(): boolean {
    return (
      this.newTeacher.employmentType === 'PERMANENT' &&
      (this.edited?.employmentType === 'VISITING' || !!this.edited?.permanentSince)
    );
  }

  /** "Permanent depuis le 19/10/2026" for a vacataire turned permanent. */
  protected statusOf(t: Teacher): string {
    const label = this.employment[t.employmentType] ?? t.employmentType;
    return t.employmentType === 'PERMANENT' && t.permanentSince
      ? `${label} depuis le ${new Date(`${t.permanentSince}T12:00:00`).toLocaleDateString('fr-FR')}`
      : label;
  }

  /** The grade his vacataire weeks are priced at: the one kept at the switch, else his grade before it. */
  protected visitingGradeLabel(): string | null {
    const t = this.edited;
    if (!t) {
      return null;
    }
    return t.visitingGrade?.fr ?? (t.employmentType === 'VISITING' ? t.grade.fr : null);
  }

  /** Whether the contract date is a Monday (none given: this week's Monday is taken). */
  protected contractOnMonday(): boolean {
    const d = this.newTeacher.permanentSince;
    return !d || new Date(`${d}T12:00:00`).getDay() === 1;
  }

  /** This week's Monday, the default start of a contract signed now. */
  protected thisMonday(): string {
    const d = new Date();
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  protected chooseEmployment(type: string): void {
    this.newTeacher.employmentType = type;
    if (this.turnsPermanent() && !this.newTeacher.permanentSince) {
      this.newTeacher.permanentSince = this.thisMonday();
    }
  }

  constructor() {
    // A new MakeUpRequest sent while the page is open appears without reloading.
    inject(LiveService)
      .work.pipe(takeUntilDestroyed())
      .subscribe((work) => {
        if (work.kind === 'MakeUpRequest') {
          this.loadMakeUps();
        }
      });
    this.year.load();
    // A workload shown belongs to one year: another year chosen in the top bar hides them.
    effect(() => {
      this.year.year();
      untracked(() => this.workloads.set({}));
    });
    this.loadTeachers();
    this.loadMakeUps();
    if (this.canCreate) {
      this.api.get<TeacherGrade[]>('/pedagogie/teacher-grades').subscribe({
        next: (list) => this.grades.set(activeOnly(list)),
        error: (e) => this.error.set(errorMessage(e)),
      });
      this.api.get<{ id: string; code: string; name: string }[]>('/reunions/departments').subscribe((list) =>
        this.departments.set(list),
      );
    }
  }

  protected showWorkload(teacher: Teacher): void {
    const academicYearId = this.year.year()?.id;
    if (!academicYearId) {
      return;
    }
    this.api.get<Workload>(`/pedagogie/teachers/${teacher.id}/workload`, { academicYearId }).subscribe({
      next: (workload) => this.workloads.update((all) => ({ ...all, [teacher.id]: workload })),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected open(t?: Teacher): void {
    this.editId = t?.id ?? null;
    this.edited = t ?? null;
    this.newTeacher = {
      firstName: t?.person.firstName ?? '',
      lastName: t?.person.lastName ?? '',
      email: t?.person.email ?? '',
      mobile: t?.person.mobile ?? '',
      employeeNumber: t?.employeeNumber ?? '',
      gradeCode: t?.gradeCode ?? '',
      employmentType: t?.employmentType ?? 'PERMANENT',
      hourlyRate: t?.hourlyRate?.amount ?? null,
      eveningHourlyRate: t?.eveningHourlyRate ?? null,
      supervisionRate: t?.supervisionRate ?? null,
      studentsToSupervise: t?.studentsToSupervise ?? null,
      semesterHours: t?.semesterHours ?? null,
      statutoryHours: t ? t.statutoryHours : 192,
      maxWeeklyHours: t ? t.maxWeeklyHours : 18,
      permanentSince: t?.permanentSince ?? null,
      departmentId: t?.departmentId ?? '',
    };
    this.creating.set(true);
  }

  protected createTeacher(): void {
    const t = this.newTeacher;
    const body = {
      // The details the form has no field for (birth date, address…) stay as they are.
      person: {
        ...this.edited?.person,
        firstName: t.firstName.trim(),
        lastName: t.lastName.trim(),
        email: t.email.trim() || null,
        mobile: t.mobile.trim() || null,
      },
      employeeNumber: t.employeeNumber.trim() || null,
      gradeCode: t.gradeCode,
      employmentType: t.employmentType,
      hireDate: this.edited?.hireDate ?? null,
      hourlyRate: { amount: t.hourlyRate, currency: 'TND' },
      eveningHourlyRate: t.eveningHourlyRate,
      supervisionRate: t.supervisionRate,
      studentsToSupervise: t.studentsToSupervise,
      semesterHours: t.semesterHours,
      statutoryHours: t.statutoryHours,
      maxWeeklyHours: t.maxWeeklyHours,
      permanentSince: t.employmentType === 'PERMANENT' ? t.permanentSince : null,
      departmentId: t.departmentId || null,
    };
    const path = '/pedagogie/teachers';
    const request = this.editId ? this.api.put(`${path}/${this.editId}`, body) : this.api.post(path, body);
    request.subscribe({
      next: () => {
        this.error.set(null);
        this.notice.set(`${t.firstName} ${t.lastName} : enregistré.`);
        this.creating.set(false);
        this.loadTeachers();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadTeachers(): void {
    this.api.get<Teacher[]>('/pedagogie/teachers').subscribe({
      next: (list) => this.teachers.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadMakeUps(): void {
    this.api.get<MakeUpRequest[]>('/pedagogie/make-up-requests', { status: 'REQUESTED' }).subscribe({
      next: (list) => this.makeUps.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected makeUpActions(r: MakeUpRequest): (RowAction | null)[] {
    const ref = { type: 'MakeUpRequest', id: r.id, what: `le rattrapage de ${r.teacherName ?? 'cet enseignant'}` };
    const decide = (status: string) => () => this.api.patch(`/pedagogie/make-up-requests/${r.id}`, { status });
    const done = () => this.loadMakeUps();
    return [
      this.act.call(ref, 'approve', decide('CONFIRMED'), done, { label: 'Confirmer' }),
      this.act.call(ref, 'refuse', decide('REJECTED'), done, { label: 'Refuser', confirm: `Refuser ${ref.what} ?` }),
      this.act.remove(ref, done),
    ];
  }

  protected teacherActions(t: Teacher): (RowAction | null)[] {
    const name = `${t.person.firstName ?? ''} ${t.person.lastName ?? ''}`.trim();
    const ref = { type: 'Teacher', id: t.id, what: `l’enseignant ${name}` };
    const done = () => this.loadTeachers();
    return [
      this.act.edit(ref, () => this.open(t)),
      this.act.activation(ref, t.active, done),
      this.act.remove(ref, done),
    ];
  }
}
