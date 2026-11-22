import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, ASSESSMENT_TYPE, errorMessage, GRID_STATUS, SESSION_TYPE, shortTime } from '@edu/core';
import { Assignment } from '../../shared/assignment.model';
import { Period, Row, Grid, Invigilation, gradeProblem, ASSESSMENT_TYPES } from './grades.model';

/** Saisie des notes: open the grid of one assessment, enter a score or a reason for each student, confirm. */
@Component({
  selector: 'edu-grades-page',
  imports: [DatePipe, FormsModule],
  templateUrl: './grades.page.html',
})
export class GradesPage {
  protected readonly sessionTypes = SESSION_TYPE;
  protected readonly assessmentLabels = ASSESSMENT_TYPE;
  protected readonly gridStatus = GRID_STATUS;
  private readonly api = inject(ApiService);

  protected readonly assessmentTypes = ASSESSMENT_TYPES;
  protected readonly time = shortTime;
  protected readonly assignments = signal<Assignment[]>([]);
  protected readonly periods = signal<Period[]>([]);
  protected readonly invigilations = signal<Invigilation[]>([]);
  protected readonly grid = signal<Grid | null>(null);
  protected readonly rows = signal<Row[]>([]);
  protected readonly message = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected assignmentId = '';
  protected periodId = '';
  protected assessmentType = 'EXAM';

  constructor() {
    const fail = (e: unknown) => this.error.set(errorMessage(e));
    this.api.get<Assignment[]>('/teacher/assignments').subscribe({ next: (a) => this.assignments.set(a), error: fail });
    this.api.get<Period[]>('/teacher/periods').subscribe({
      next: (periods) => {
        this.periods.set(periods);
        this.periodId = periods[0]?.id ?? '';
      },
      error: fail,
    });
    this.api
      .get<Invigilation[]>('/teacher/invigilations')
      .subscribe({ next: (i) => this.invigilations.set(i), error: fail });
  }

  protected locked(grid: Grid): boolean {
    return grid.status === 'CONFIRMED' || grid.status === 'PUBLISHED';
  }

  protected open(): void {
    const body = {
      teachingAssignmentId: this.assignmentId,
      academicPeriodId: this.periodId,
      assessmentType: this.assessmentType,
    };
    this.api.post<Grid>('/teacher/grade-grids', body).subscribe({
      next: (grid) => this.show(grid, null),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected save(grid: Grid): void {
    const problem = this.firstProblem(grid);
    if (problem) {
      this.error.set(problem);
      return;
    }
    this.api
      .put<Grid>(`/teacher/grade-grids/${grid.id}/grades`, {
        grades: this.payload(),
      })
      .subscribe({
        next: (saved) => this.show(saved, 'Notes enregistrées.'),
        error: (e) => this.error.set(errorMessage(e)),
      });
  }

  protected confirm(grid: Grid): void {
    const problem = this.firstProblem(grid);
    if (problem) {
      this.error.set(problem);
      return;
    }
    this.api
      .put<Grid>(`/teacher/grade-grids/${grid.id}/grades`, {
        grades: this.payload(),
      })
      .subscribe({
        next: () =>
          this.api.post<Grid>(`/teacher/grade-grids/${grid.id}/confirm`, {}).subscribe({
            next: (confirmed) => this.show(confirmed, 'Grille confirmée. La scolarité la publiera aux étudiants.'),
            error: (e) => this.error.set(errorMessage(e)),
          }),
        error: (e) => this.error.set(errorMessage(e)),
      });
  }

  private payload() {
    return this.rows().map((r) => ({
      studentId: r.studentId,
      score: r.score ?? null,
      reason: r.reason || null,
    }));
  }

  private firstProblem(grid: Grid): string | null {
    for (const row of this.rows()) {
      const problem = gradeProblem(row.score ?? null, row.reason || null, grid.maxScore);
      if (problem) {
        return `${row.fullName} : ${problem}`;
      }
    }
    return null;
  }

  private show(grid: Grid, message: string | null): void {
    this.error.set(null);
    this.grid.set(grid);
    this.rows.set(grid.rows.map((r) => ({ ...r })));
    this.message.set(message);
  }
}
