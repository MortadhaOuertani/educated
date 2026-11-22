import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ApiService, EMPLOYMENT_TYPE, SessionService, errorMessage, shortTime, LiveService } from '@edu/core';
import { CurrentYearService } from '../../core/current-year.service';
import { MakeUpRequest, Teacher, TeacherGrade, Workload, workloadText } from './teaching.model';

/** Pédagogie: the teachers (add one, see their workload) and the make-up sessions waiting for a decision. */
@Component({
  selector: 'edu-teaching-page',
  imports: [DatePipe, FormsModule],
  templateUrl: './teaching.page.html',
})
export class TeachingPage {
  private readonly api = inject(ApiService);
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
  protected readonly workloads = signal<Record<string, Workload>>({});
  protected readonly makeUps = signal<MakeUpRequest[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected newTeacher = {
    firstName: '',
    lastName: '',
    email: '',
    employeeNumber: '',
    gradeCode: '',
    employmentType: 'PERMANENT',
    hourlyRate: 45,
    statutoryHours: 192,
    maxWeeklyHours: 18,
  };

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
    this.loadTeachers();
    this.loadMakeUps();
    if (this.canCreate) {
      this.api.get<TeacherGrade[]>('/pedagogie/teacher-grades').subscribe({
        next: (list) => this.grades.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  protected decide(request: MakeUpRequest, status: 'CONFIRMED' | 'REJECTED'): void {
    this.api.patch(`/pedagogie/make-up-requests/${request.id}`, { status }).subscribe({
      next: () => this.loadMakeUps(),
      error: (e) => this.error.set(errorMessage(e)),
    });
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

  protected createTeacher(): void {
    const t = this.newTeacher;
    const body = {
      person: { firstName: t.firstName.trim(), lastName: t.lastName.trim(), email: t.email.trim() || null },
      employeeNumber: t.employeeNumber.trim() || null,
      gradeCode: t.gradeCode,
      employmentType: t.employmentType,
      hourlyRate: { amount: t.hourlyRate, currency: 'TND' },
      statutoryHours: t.statutoryHours,
      maxWeeklyHours: t.maxWeeklyHours,
    };
    this.api.post('/pedagogie/teachers', body).subscribe({
      next: () => {
        this.error.set(null);
        this.notice.set(`${t.firstName} ${t.lastName} est ajouté(e) aux enseignants.`);
        this.newTeacher = { ...this.newTeacher, firstName: '', lastName: '', email: '', employeeNumber: '' };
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
}
