import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService, PageResponse, STUDENT_STATUS, SessionService, Student, errorMessage } from '@edu/core';

/** Students: search the list and create a new student. */
@Component({
  selector: 'edu-students-page',
  imports: [FormsModule, RouterLink],
  templateUrl: './students.page.html',
})
export class StudentsPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  protected readonly statuses = STUDENT_STATUS;
  protected readonly page = signal<PageResponse<Student> | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly createError = signal<string | null>(null);
  protected search = '';
  protected newStudent = {
    matricule: '',
    lastName: '',
    firstName: '',
    email: '',
    birthDate: '',
  };

  constructor() {
    this.load(0);
  }

  protected load(page: number): void {
    this.api.get<PageResponse<Student>>('/scolarite/students', { search: this.search, page, size: 20 }).subscribe({
      next: (result) => {
        this.page.set(result);
        this.error.set(null);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected create(): void {
    const s = this.newStudent;
    const body = {
      matricule: s.matricule.trim(),
      person: {
        firstName: s.firstName.trim(),
        lastName: s.lastName.trim(),
        email: s.email || null,
        birthDate: s.birthDate || null,
      },
    };
    this.api.post<Student>('/scolarite/students', body).subscribe({
      next: (student) => void this.router.navigate(['/apprenants', student.id]),
      error: (e) => this.createError.set(errorMessage(e)),
    });
  }
}
