import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
import { FormsModule } from '@angular/forms';
import {
  RowAction,
  RowActionsComponent,
  RecordActionsDirective,
  RecordViewsComponent,
  RecordCard,
  FilterBarComponent,
  FilterField,
  FilterValues,
  ModalComponent,
  applyFilters,
  initialsOf,
  optionsOf,
  toneOf,
} from '@edu/ui';
import { nextStatuses, ACTION_LABELS } from './document-requests.model';
import { dayTime, toneOfBadge } from '../../shared/record-text';
import { RecordActions } from '../../shared/record-actions.service';

const TABS = [
  { value: 'SUBMITTED', label: 'Déposées', empty: 'déposée' },
  { value: 'IN_PROGRESS', label: 'En traitement', empty: 'en traitement' },
  { value: 'DONE', label: 'Traitées', empty: 'traitée' },
  { value: 'REJECTED', label: 'Refusées', empty: 'refusée' },
  { value: '', label: 'Toutes', empty: '' },
];

/** Document requests: list them by status and move each one to its next step. */
@Component({
  selector: 'edu-document-requests-page',
  imports: [
    RowActionsComponent,
    NgTemplateOutlet,
    RecordActionsDirective,
    RecordViewsComponent,
    DatePipe,
    FormsModule,
    ModalComponent,
    FilterBarComponent,
  ],
  templateUrl: './document-requests.page.html',
})
export class DocumentRequestsPage {
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  protected readonly canProcess = inject(SessionService).can('DocumentRequest', 'WRITE');

  protected readonly statuses = DOCUMENT_STATUS;
  protected readonly languages = DOCUMENT_LANGUAGE;
  protected readonly next = nextStatuses;
  protected readonly tabs = TABS;
  protected readonly filterFields: FilterField[] = [
    { key: 'studentName', label: 'Apprenant' },
    { key: 'matricule', label: 'Matricule' },
    { key: 'documentType.label', label: 'Document' },
    { key: 'documentType.language', label: 'Langue', type: 'select', options: optionsOf(DOCUMENT_LANGUAGE) },
    { key: 'reason', label: 'Motif' },
    { key: 'requestedAt', label: 'Date', type: 'date' },
    {
      key: 'status',
      label: 'Statut',
      type: 'select',
      options: Object.entries(DOCUMENT_STATUS).map(([value, s]) => ({ value, label: s.label })),
    },
  ];
  protected readonly filters = signal<FilterValues>({});
  protected readonly shown = computed(() => applyFilters(this.requests() ?? [], this.filterFields, this.filters()));
  protected readonly card = (r: ReturnType<typeof this.shown>[number]): RecordCard => ({
    title: r.studentName ?? '—',
    subtitle: r.documentType.label.fr,
    status: { label: DOCUMENT_STATUS[r.status].label, tone: toneOfBadge(DOCUMENT_STATUS[r.status].badge) },
    facts: [
      ['Matricule', r.matricule],
      ['Motif', r.reason],
      ['Déposée le', dayTime(r.requestedAt)],
    ],
  });
  /** The request being refused (its pop-up asks for the reason). */
  protected readonly refusing = signal<DocumentRequest | null>(null);
  protected readonly refuseOpen = signal(false);
  protected rejectionReason = '';
  protected readonly tone = toneOf;
  protected readonly initials = initialsOf;
  /** Null while loading, so the table shows grey rows. */
  protected readonly requests = signal<DocumentRequest[] | null>(null);
  protected readonly emptyLabel = signal(TABS[0].empty);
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

  protected show(status: string): void {
    this.status = status;
    this.emptyLabel.set(TABS.find((tab) => tab.value === status)?.empty ?? '');
    this.requests.set(null);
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
    if (status === 'REJECTED') {
      this.refusing.set(request);
      this.rejectionReason = '';
      this.refuseOpen.set(true);
      return;
    }
    this.send(request, status, null);
  }

  protected confirmRefusal(): void {
    const request = this.refusing();
    const reason = this.rejectionReason.trim();
    if (request && reason) {
      this.refuseOpen.set(false);
      this.send(request, 'REJECTED', reason);
    }
  }

  private send(request: DocumentRequest, status: DocumentRequestStatus, rejectionReason: string | null): void {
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

  protected requestActions(r: DocumentRequest): (RowAction | null)[] {
    const ref = { type: 'DocumentRequest', id: r.id, what: `la demande de ${r.studentName ?? 'cet apprenant'}` };
    const step = r.status === 'SUBMITTED' ? 'IN_PROGRESS' : 'DONE';
    const off = this.next(r.status).length > 0 ? null : 'déjà traitée';
    return [
      this.canProcess ? { kind: 'approve', label: ACTION_LABELS[step], run: () => this.change(r, step), off } : null,
      this.canProcess ? { kind: 'refuse', run: () => this.change(r, 'REJECTED'), off } : null,
      this.act.remove(ref, () => this.load()),
    ];
  }
}
