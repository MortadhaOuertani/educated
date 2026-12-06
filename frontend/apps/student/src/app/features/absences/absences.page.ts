import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage, shortTime } from '@edu/core';
import { IconComponent, TilesComponent } from '@edu/ui';
import { proofProblem } from '../../shared/proof-file';
import {
  ABSENCE_LEVEL,
  AbsenceLine,
  AbsenceRequest,
  EntryTicket,
  REQUEST_STATUS,
  Statistic,
  TICKET_REASON,
  subjectTiles,
} from './absences.model';

/** Mes absences: rate per subject, absences and late arrivals, justification requests and entry tickets. */
@Component({
  selector: 'edu-absences-page',
  imports: [DatePipe, FormsModule, IconComponent, TilesComponent],
  templateUrl: './absences.page.html',
})
export class AbsencesPage {
  private readonly api = inject(ApiService);

  protected readonly levels = ABSENCE_LEVEL;
  protected readonly tilesOf = subjectTiles;
  protected readonly requestStatus = REQUEST_STATUS;
  protected readonly time = shortTime;
  protected readonly statistics = signal<Statistic[]>([]);
  protected readonly absences = signal<AbsenceLine[]>([]);
  protected readonly requests = signal<AbsenceRequest[]>([]);
  protected readonly tickets = signal<EntryTicket[]>([]);
  protected readonly ticketReasons = TICKET_REASON;
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly sending = signal(false);

  protected from = '';
  protected to = '';
  protected reason = '';
  private proof: File | null = null;

  constructor() {
    this.load();
    this.api.get<EntryTicket[]>('/student/entry-tickets').subscribe({
      next: (list) => this.tickets.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected pickProof(event: Event): void {
    this.proof = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.formError.set(proofProblem(this.proof));
  }

  protected submit(): void {
    const problem = proofProblem(this.proof);
    if (problem) {
      this.formError.set(problem);
      return;
    }
    const form = new FormData();
    form.append('fromDateTime', this.from);
    form.append('toDateTime', this.to);
    form.append('reason', this.reason);
    if (this.proof) {
      form.append('proof', this.proof);
    }
    this.sending.set(true);
    this.api.postForm('/student/absence-requests', form).subscribe({
      next: () => {
        this.sending.set(false);
        this.from = '';
        this.to = '';
        this.reason = '';
        this.formError.set(null);
        this.load();
      },
      error: (e) => {
        this.sending.set(false);
        this.formError.set(errorMessage(e));
      },
    });
  }

  private load(): void {
    this.api
      .get<{
        absences: AbsenceLine[];
        statistics: Statistic[];
      }>('/student/absences')
      .subscribe({
        next: (data) => {
          this.absences.set(data.absences);
          this.statistics.set(data.statistics);
        },
        error: (e) => this.error.set(errorMessage(e)),
      });
    this.api.get<AbsenceRequest[]>('/student/absence-requests').subscribe({
      next: (requests) => this.requests.set(requests),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
