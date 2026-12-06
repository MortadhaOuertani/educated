import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService, DOCUMENT_LANGUAGE, DOCUMENT_STATUS, DocumentRequest, DocumentType, errorMessage } from '@edu/core';
import { IconComponent } from '@edu/ui';
import { proofProblem } from '../../shared/proof-file';

/** Document requests: ask for a document and follow the requests already made. */
@Component({
  selector: 'edu-document-requests-page',
  imports: [FormsModule, DatePipe, IconComponent],
  templateUrl: './document-requests.page.html',
})
export class DocumentRequestsPage {
  private readonly api = inject(ApiService);

  protected readonly statuses = DOCUMENT_STATUS;
  protected readonly languages = DOCUMENT_LANGUAGE;
  protected readonly types = signal<DocumentType[]>([]);
  protected readonly requests = signal<DocumentRequest[]>([]);
  protected readonly sending = signal(false);
  protected readonly sent = signal(false);
  protected readonly formError = signal<string | null>(null);

  /** « Documents fréquents » of the home page opens this form on its document (?type=…). */
  protected documentTypeId = inject(ActivatedRoute).snapshot.queryParamMap.get('type') ?? '';
  protected reason = '';
  private proof: File | null = null;
  /** The chosen proof's name, shown in the drop zone. */
  protected readonly proofName = signal('');

  constructor() {
    this.api.get<DocumentType[]>('/scolarite/document-types').subscribe({
      next: (types) => this.types.set(types),
      error: (e) => this.formError.set(errorMessage(e)),
    });
    this.loadRequests();
  }

  protected pickProof(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.proof = file;
    this.proofName.set(file?.name ?? '');
    this.formError.set(proofProblem(file));
  }

  protected submit(): void {
    const problem = proofProblem(this.proof);
    if (problem || !this.documentTypeId) {
      this.formError.set(problem ?? 'Choisissez un document.');
      return;
    }
    const form = new FormData();
    form.append('documentTypeId', this.documentTypeId);
    if (this.reason.trim()) {
      form.append('reason', this.reason.trim());
    }
    if (this.proof) {
      form.append('proof', this.proof);
    }
    this.sending.set(true);
    this.sent.set(false);
    this.formError.set(null);
    this.api.postForm<DocumentRequest>('/student/document-requests', form).subscribe({
      next: () => {
        this.sending.set(false);
        this.sent.set(true);
        this.documentTypeId = '';
        this.reason = '';
        this.loadRequests();
      },
      error: (e) => {
        this.sending.set(false);
        this.formError.set(errorMessage(e));
      },
    });
  }

  private loadRequests(): void {
    this.api.get<DocumentRequest[]>('/student/document-requests').subscribe({
      next: (requests) => this.requests.set(requests),
      error: (e) => this.formError.set(errorMessage(e)),
    });
  }
}
