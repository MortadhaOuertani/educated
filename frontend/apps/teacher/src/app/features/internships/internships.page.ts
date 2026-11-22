import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ApiService, errorMessage, INTERNSHIP_STATUS, JURY_ROLE, shortTime } from '@edu/core';
import { Internship, Jury } from './internships.model';

/** Stages encadrés: authorize the defense of the students you supervise, see your juries. */
@Component({
  selector: 'edu-internships-page',
  imports: [DatePipe],
  templateUrl: './internships.page.html',
})
export class InternshipsPage {
  protected readonly statuses = INTERNSHIP_STATUS;
  protected readonly juryRoles = JURY_ROLE;
  private readonly api = inject(ApiService);

  protected readonly time = shortTime;
  protected readonly internships = signal<Internship[]>([]);
  protected readonly juries = signal<Jury[]>([]);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.load();
    this.api.get<Jury[]>('/teacher/juries').subscribe({
      next: (juries) => this.juries.set(juries),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected authorize(internship: Internship): void {
    this.api.post(`/teacher/internships/${internship.id}/authorize-defense`, {}).subscribe({
      next: () => this.load(),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private load(): void {
    this.api.get<Internship[]>('/teacher/internships').subscribe({
      next: (list) => this.internships.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
