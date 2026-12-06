import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ApiService, ASSESSMENT_TYPE, errorMessage, shortTime } from '@edu/core';
import { IconComponent } from '@edu/ui';
import { Exam, Grade, ReportCard, GRADE_REASON } from './grades.model';

/** Examens et notes: published exam calendar, published grades and report cards. */
@Component({
  selector: 'edu-grades-page',
  imports: [DatePipe, DecimalPipe, IconComponent],
  templateUrl: './grades.page.html',
})
export class GradesPage {
  protected readonly assessmentLabels = ASSESSMENT_TYPE;
  private readonly api = inject(ApiService);

  protected readonly reasons = GRADE_REASON;
  protected readonly time = shortTime;
  protected readonly exams = signal<Exam[]>([]);
  protected readonly grades = signal<Grade[]>([]);
  protected readonly reportCards = signal<ReportCard[]>([]);
  protected readonly error = signal<string | null>(null);

  constructor() {
    const fail = (e: unknown) => this.error.set(errorMessage(e));
    this.api.get<Exam[]>('/student/exams').subscribe({ next: (e) => this.exams.set(e), error: fail });
    this.api.get<Grade[]>('/student/grades').subscribe({ next: (g) => this.grades.set(g), error: fail });
    this.api
      .get<ReportCard[]>('/student/report-cards')
      .subscribe({ next: (r) => this.reportCards.set(r), error: fail });
  }
}
