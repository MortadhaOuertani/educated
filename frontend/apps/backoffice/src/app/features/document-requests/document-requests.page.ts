import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  ApiService,
  DOCUMENT_LANGUAGE,
  DOCUMENT_STATUS,
  DocumentRequest,
  DocumentRequestStatus,
  PageResponse,
  SessionService,
  errorMessage,
  LiveService,
} from '@edu/core';
import { nextStatuses, ACTION_LABELS } from './document-requests.model';

/** Document requests: list them by status and move each one to its next step. */
@Component({
  selector: 'edu-document-requests-page',
  imports: [FormsModule, DatePipe],
  templateUrl: './document-requests.page.html',
})
export class DocumentRequestsPage {
  private readonly api = inject(ApiService);
  protected readonly canProcess = inject(SessionService).can('DocumentRequest', 'WRITE');

  protected readonly statuses = DOCUMENT_STATUS;
  protected readonly languages = DOCUMENT_LANGUAGE;
  protected readonly actionLabels = ACTION_LABELS;
  protected readonly next = nextStatuses;
  protected readonly requests = signal<DocumentRequest[]>([]);
  protected readonly error = signal<string | null>(null);
  protected status = 'SUBMITTED';

  constructor() {
    // A new DocumentRequest sent while the page is open appears without reloading.
    inject(LiveService)
      .work.pipe(takeUntilDestroyed())
      .subscribe((work) => {
        if (work.kind === 'DocumentRequest') {
          this.load();
        }
      });
    this.load();
  }

  protected load(): void {
    this.api
      .get<PageResponse<DocumentRequest>>('/scolarite/document-requests', { status: this.status, size: 100 })
      .subscribe({
        next: (page) => {
          this.requests.set(page.content);
          this.error.set(null);
        },
        error: (e) => this.error.set(errorMessage(e)),
      });
  }

  protected change(request: DocumentRequest, status: DocumentRequestStatus): void {
    let rejectionReason: string | null = null;
    if (status === 'REJECTED') {
      rejectionReason = window.prompt('Motif du refus :');
      if (!rejectionReason) {
        return;
      }
    }
    this.api
      .patch(`/scolarite/document-requests/${request.id}/status`, {
        status,
        rejectionReason,
      })
      .subscribe({
        next: () => this.load(),
        error: (e) => this.error.set(errorMessage(e)),
      });
  }
}
