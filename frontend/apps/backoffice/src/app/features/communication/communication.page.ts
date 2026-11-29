import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage, PUBLICATION_STATUS, SessionService } from '@edu/core';
import { CurrentYearService } from '../../core/current-year.service';
import {
  RowAction,
  RowActionsComponent,
  RecordActionsDirective,
  RecordViewsComponent,
  RecordCard,
  ComboboxComponent,
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  ModalComponent,
  applyFilters,
  optionsOf,
} from '@edu/ui';
import { AUDIENCES } from '../../shared/audiences';

const AUDIENCE_LABELS = Object.fromEntries(AUDIENCES.map((a) => [a.value, a.label]));
import { News, SentMessage } from './communication.model';
import { RecordActions } from '../../shared/record-actions.service';
import { dayTime, day } from '../../shared/record-text';

/** Communication: send a message to an audience (one class if needed) and publish news. */
@Component({
  selector: 'edu-communication-page',
  imports: [
    RowActionsComponent,
    NgTemplateOutlet,
    RecordActionsDirective,
    RecordViewsComponent,
    ComboboxComponent,
    DatePipe,
    FormsModule,
    IconComponent,
    ModalComponent,
    FilterBarComponent,
  ],
  templateUrl: './communication.page.html',
})
export class CommunicationPage {
  protected readonly publication = PUBLICATION_STATUS;
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  private readonly session = inject(SessionService);

  protected readonly year = inject(CurrentYearService);
  protected readonly audiences = AUDIENCES;
  protected readonly canSend = this.session.can('Message', 'CREATE');
  protected readonly canNews = this.session.can('News', 'READ');
  protected readonly sent = signal<SentMessage[]>([]);
  protected readonly news = signal<News[]>([]);
  protected readonly error = signal<string | null>(null);

  protected readonly audienceLabels = AUDIENCE_LABELS;
  protected readonly sentFields: FilterField[] = [
    { key: 'subject', label: 'Objet' },
    { key: 'audience', label: 'Destinataires', type: 'select', options: optionsOf(AUDIENCE_LABELS) },
    { key: 'recipients', label: 'Nombre de destinataires' },
    { key: 'sentAt', label: 'Envoyé le', type: 'date' },
  ];
  protected readonly sentFilters = signal<FilterValues>({});
  protected readonly shownSent = computed(() => applyFilters(this.sent(), this.sentFields, this.sentFilters()));
  protected readonly sentCard = (m: ReturnType<typeof this.shownSent>[number]): RecordCard => ({
    title: m.subject,
    subtitle: this.audienceLabels[m.audience] ?? m.audience,
    facts: [
      ['Destinataires', m.recipients],
      ['Envoyé le', dayTime(m.sentAt)],
    ],
  });
  protected readonly newsFields: FilterField[] = [
    { key: 'title', label: 'Titre' },
    { key: 'audience', label: 'Pour', type: 'select', options: optionsOf(AUDIENCE_LABELS) },
    { key: 'status', label: 'État', type: 'select', options: optionsOf(PUBLICATION_STATUS) },
    { key: 'publishedAt', label: 'Publiée le', type: 'date' },
  ];
  protected readonly newsFilters = signal<FilterValues>({});
  protected readonly shownNews = computed(() => applyFilters(this.news(), this.newsFields, this.newsFilters()));
  protected readonly newsCard = (n: ReturnType<typeof this.shownNews>[number]): RecordCard => ({
    title: n.title,
    subtitle: this.audienceLabels[n.audience] ?? n.audience,
    status: { label: this.publication[n.status] ?? n.status, tone: n.status === 'PUBLISHED' ? 'success' : '' },
    facts: [['Publiée le', day(n.publishedAt)]],
  });
  protected readonly messageOpen = signal(false);
  protected readonly newsOpen = signal(false);

  protected audience = 'STUDENTS';
  protected classId = '';
  protected subject = '';
  protected body = '';
  protected editId: string | null = null;
  protected newsTitle = '';
  protected newsBody = '';
  protected newsAudience = 'ALL';

  constructor() {
    this.year.load();
    this.loadSent();
    if (this.canNews) {
      this.loadNews();
    }
  }

  protected send(): void {
    const message = {
      subject: this.subject,
      body: this.body,
      audience: this.audience,
      schoolClassId: this.audience === 'STUDENTS' && this.classId ? this.classId : null,
      category: 'SCOLARITE',
    };
    this.api.post('/communication/messages', message).subscribe({
      next: () => {
        this.subject = '';
        this.body = '';
        this.messageOpen.set(false);
        this.error.set(null);
        this.loadSent();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected openNews(n?: News): void {
    this.editId = n?.id ?? null;
    this.newsTitle = n?.title ?? '';
    this.newsBody = n?.body ?? '';
    this.newsAudience = n?.audience ?? 'ALL';
    this.newsOpen.set(true);
  }

  protected createNews(): void {
    const body = { title: this.newsTitle, body: this.newsBody || null, audience: this.newsAudience };
    const path = '/communication/news';
    const request = this.editId ? this.api.put(`${path}/${this.editId}`, body) : this.api.post(path, body);
    request.subscribe({
      next: () => {
        this.newsOpen.set(false);
        this.error.set(null);
        this.loadNews();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadSent(): void {
    this.api.get<SentMessage[]>('/communication/messages').subscribe({
      next: (list) => this.sent.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadNews(): void {
    this.api.get<News[]>('/communication/news').subscribe({
      next: (list) => this.news.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected newsActions(n: News): (RowAction | null)[] {
    const ref = { type: 'News', id: n.id, what: `l’actualité « ${n.title} »` };
    const done = () => this.loadNews();
    return [
      this.act.edit(ref, () => this.openNews(n)),
      n.status === 'PUBLISHED'
        ? this.act.state(ref, 'unpublish', 'UNPUBLISH', done)
        : this.act.call(ref, 'publish', () => this.api.post(`/communication/news/${n.id}/publish`, {}), done),
      this.act.remove(ref, done),
    ];
  }

  /** A sent message cannot change; it can be sent again as a new one, or taken back from the inboxes. */
  protected messageActions(m: SentMessage): (RowAction | null)[] {
    const ref = { type: 'Message', id: m.id, what: `le message « ${m.subject} »` };
    return [
      this.canSend ? { kind: 'duplicate', label: 'Renvoyer', run: () => this.resend(m) } : null,
      this.act.remove(ref, () => this.loadSent(), null, `/communication/messages/${m.id}`),
    ];
  }

  private resend(m: SentMessage): void {
    this.subject = m.subject;
    this.body = m.body ?? '';
    this.audience = m.audience;
    this.messageOpen.set(true);
  }
}
