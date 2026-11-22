import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, INTERNSHIP_STATUS, errorMessage } from '@edu/core';
import { Internship, Options } from './internship.model';

/** Mon stage: declare an internship, upload the report and request the defense. */
@Component({
  selector: 'edu-internship-page',
  imports: [DatePipe, FormsModule],
  templateUrl: './internship.page.html',
})
export class InternshipPage {
  private readonly api = inject(ApiService);

  protected readonly statuses = INTERNSHIP_STATUS;
  protected readonly internships = signal<Internship[]>([]);
  protected readonly options = signal<Options | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);

  protected natureId = '';
  protected companyName = '';
  protected title = '';
  protected startDate = '';
  protected endDate = '';
  protected sessionId = '';

  constructor() {
    this.api.get<Options>('/student/internship-options').subscribe({
      next: (options) => this.options.set(options),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.load();
  }

  protected documentList(internship: Internship): string {
    return internship.documents.map((d) => d.documentType).join(', ') || 'aucun';
  }

  protected declare(): void {
    const existing = this.options()?.companies.find(
      (c) => c.name.toLowerCase() === this.companyName.trim().toLowerCase(),
    );
    const body = {
      natureId: this.natureId,
      companyId: existing?.id ?? null,
      newCompany: existing ? null : { name: this.companyName.trim() },
      title: this.title,
      startDate: this.startDate,
      endDate: this.endDate,
    };
    this.api.post<Internship>('/student/internships', body).subscribe({
      next: () => {
        this.formError.set(null);
        this.natureId = '';
        this.companyName = '';
        this.title = '';
        this.load();
      },
      error: (e) => this.formError.set(errorMessage(e)),
    });
  }

  protected upload(internship: Internship, event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) {
      return;
    }
    const form = new FormData();
    form.append('documentType', 'REPORT');
    form.append('file', file);
    this.api.postForm(`/student/internships/${internship.id}/documents`, form).subscribe({
      next: () => this.load(),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected requestDefense(internship: Internship): void {
    this.api
      .post(`/student/internships/${internship.id}/defense-request`, {
        defenseSessionId: this.sessionId,
      })
      .subscribe({
        next: () => this.load(),
        error: (e) => this.error.set(errorMessage(e)),
      });
  }

  private load(): void {
    this.api.get<Internship[]>('/student/internships').subscribe({
      next: (list) => this.internships.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
