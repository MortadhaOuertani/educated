import { Injectable, inject, signal } from '@angular/core';
import { ApiService, StudentProfile } from '@edu/core';

/**
 * Whether the signed-in student is enrolled this year (in a class): the messagerie is closed otherwise.
 * Null until known.
 */
@Injectable({ providedIn: 'root' })
export class EnrollmentService {
  private readonly api = inject(ApiService);
  readonly enrolled = signal<boolean | null>(null);

  load(): void {
    this.api.get<StudentProfile>('/student/profile').subscribe({
      next: (p) => this.enrolled.set(p.currentClass !== null),
      error: () => this.enrolled.set(null),
    });
  }
}
