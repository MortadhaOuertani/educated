import { DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, ASSESSMENT_TYPE, errorMessage, SessionService } from '@edu/core';
import { CurrentYearService } from '../../core/current-year.service';
import { Grid, ReportCard, GRID_STATUS } from './exams.model';

/** Examens et notes: publish the confirmed grids of a class, then generate and publish the report cards. */
@Component({
  selector: 'edu-exams-page',
  imports: [DecimalPipe, FormsModule],
  templateUrl: './exams.page.html',
})
export class ExamsPage {
  protected readonly assessmentLabels = ASSESSMENT_TYPE;
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

  protected readonly year = inject(CurrentYearService);
  protected readonly canPublish = this.session.can('GradeGrid', 'WRITE');
  protected readonly statuses = GRID_STATUS;
  protected readonly grids = signal<Grid[]>([]);
  protected readonly cards = signal<ReportCard[]>([]);
  protected readonly error = signal<string | null>(null);
  protected classId = '';
  protected periodId = '';

  constructor() {
    this.year.load();
  }

  protected load(): void {
    if (!this.periodId) {
      this.periodId = this.year.year()?.periods?.[0]?.id ?? '';
    }
    if (!this.classId || !this.periodId) {
      return;
    }
    const query = {
      schoolClassId: this.classId,
      academicPeriodId: this.periodId,
    };
    this.api.get<Grid[]>('/examens/grade-grids', query).subscribe({
      next: (list) => this.grids.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<ReportCard[]>('/examens/report-cards', query).subscribe({
      next: (list) => this.cards.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected publishGrid(grid: Grid): void {
    this.api.post(`/examens/grade-grids/${grid.id}/publish`, {}).subscribe({
      next: () => this.load(),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected generate(): void {
    this.post('/examens/report-cards/generate');
  }

  protected publishCards(): void {
    this.post('/examens/report-cards/publish');
  }

  private post(path: string): void {
    this.api.post<ReportCard[]>(path, { schoolClassId: this.classId, academicPeriodId: this.periodId }).subscribe({
      next: (cards) => {
        this.error.set(null);
        this.cards.set(cards);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
