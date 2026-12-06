import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '@edu/core';
import { IconComponent } from '../icon/icon.component';
import { AttachmentsComponent } from './attachments.component';
import { CommTabsComponent } from './comm-tabs.component';
import { FileView, Mail, Picker, Reach, plural } from './mail.model';
import { RecipientPickerComponent } from './recipient-picker.component';
import { RichTextComponent, plainText } from './rich-text.component';

/**
 * Nouveau message, the same in the three portals: recipients among those the person may write to, a subject, the
 * message and attachments; sent at once or kept as a draft. "?draft={id}" takes a draft back.
 */
@Component({
  selector: 'edu-compose-page',
  imports: [RouterLink, IconComponent, RecipientPickerComponent, AttachmentsComponent, CommTabsComponent, RichTextComponent],
  templateUrl: './compose.page.html',
})
export class ComposePage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  protected readonly picker = signal<Picker | null>(null);
  protected readonly targets = signal<string[]>([]);
  protected readonly subject = signal('');
  protected readonly body = signal('');
  protected readonly files = signal<FileView[]>([]);
  protected readonly draftId = signal<string | null>(null);
  protected readonly savedAt = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly tried = signal(false);
  /** After sending: to how many people. */
  protected readonly sentTo = signal<string | null>(null);
  protected readonly sentSubject = signal('');

  constructor() {
    this.api.get<Picker>('/me/recipients', { mode: 'message' }).subscribe({
      next: (p) => this.picker.set(p),
      error: (e) => this.error.set(errorMessage(e)),
    });
    const draft = inject(ActivatedRoute).snapshot.queryParamMap.get('draft');
    if (draft) {
      this.api.get<Mail>('/me/mail/' + draft).subscribe({
        next: (m) => {
          this.draftId.set(m.id);
          this.subject.set(m.subject === '(Sans objet)' ? '' : m.subject);
          this.body.set(m.body ?? '');
          this.targets.set(m.to.map((t) => t.key));
          this.files.set(m.attachments);
        },
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  protected targetError(): string | null {
    return this.tried() && !this.targets().length ? 'Choisissez au moins un destinataire.' : null;
  }

  protected subjectError(): string | null {
    return this.tried() && !this.subject().trim() ? 'Indiquez l’objet du message.' : null;
  }

  protected bodyError(): string | null {
    return this.tried() && !plainText(this.body()).trim() ? 'Écrivez le message.' : null;
  }

  protected send(event: Event): void {
    event.preventDefault();
    this.tried.set(true);
    if (this.targetError() || this.subjectError() || this.bodyError() || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const subject = this.subject().trim();
    this.api.post<unknown>('/me/mail', this.request()).subscribe({
      next: () => {
        this.api.post<Reach>('/me/recipients/count', { targets: this.targets() }).subscribe({
          next: (r) => this.done(subject, plural(r.total, 'personne', 'personnes')),
          error: () => this.done(subject, 'ses destinataires'),
        });
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  protected saveDraft(): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api.post<{ id: string }>('/me/mail/drafts', this.request()).subscribe({
      next: (d) => {
        this.busy.set(false);
        this.draftId.set(d.id);
        this.savedAt.set(new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  protected reset(): void {
    this.targets.set([]);
    this.subject.set('');
    this.body.set('');
    this.files.set([]);
    this.draftId.set(null);
    this.savedAt.set(null);
    this.tried.set(false);
    this.sentTo.set(null);
    void this.router.navigate([], { queryParams: {} });
  }

  private done(subject: string, to: string): void {
    this.busy.set(false);
    this.sentSubject.set(subject);
    this.sentTo.set(to);
  }

  private request() {
    return {
      subject: this.subject(),
      body: this.body(),
      targets: this.targets(),
      fileIds: this.files().map((f) => f.id),
      draftId: this.draftId(),
    };
  }
}
