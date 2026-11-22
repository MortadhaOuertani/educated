import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage, PUBLICATION_STATUS, SessionService } from '@edu/core';
import { CurrentYearService } from '../../core/current-year.service';
import { AUDIENCES } from '../../shared/audiences';
import { News, SentMessage } from './communication.model';

/** Communication: send a message to an audience (one class if needed) and publish news. */
@Component({
  selector: 'edu-communication-page',
  imports: [DatePipe, FormsModule],
  templateUrl: './communication.page.html',
})
export class CommunicationPage {
  protected readonly publication = PUBLICATION_STATUS;
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

  protected readonly year = inject(CurrentYearService);
  protected readonly audiences = AUDIENCES;
  protected readonly canSend = this.session.can('Message', 'CREATE');
  protected readonly canNews = this.session.can('News', 'READ');
  protected readonly sent = signal<SentMessage[]>([]);
  protected readonly news = signal<News[]>([]);
  protected readonly error = signal<string | null>(null);

  protected audience = 'STUDENTS';
  protected classId = '';
  protected subject = '';
  protected body = '';
  protected newsTitle = '';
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
        this.error.set(null);
        this.loadSent();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected createNews(): void {
    this.api
      .post('/communication/news', {
        title: this.newsTitle,
        audience: this.newsAudience,
      })
      .subscribe({
        next: () => {
          this.newsTitle = '';
          this.loadNews();
        },
        error: (e) => this.error.set(errorMessage(e)),
      });
  }

  protected publish(item: News): void {
    this.api.post(`/communication/news/${item.id}/publish`, {}).subscribe({
      next: () => this.loadNews(),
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
}
