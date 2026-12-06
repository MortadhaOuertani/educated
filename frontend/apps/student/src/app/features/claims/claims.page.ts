import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '@edu/core';
import { ComboboxComponent, IconComponent, MailItem, listDate } from '@edu/ui';

/** What a complaint is about; the subject of the message starts with it so the staff sort them at a glance. */
export const CLAIM_TOPICS = [
  { value: 'Note', label: 'Une note ou un examen' },
  { value: 'Absence', label: 'Une absence enregistrée' },
  { value: 'Paiement', label: 'Un paiement ou une échéance' },
  { value: 'Emploi du temps', label: 'L’emploi du temps' },
  { value: 'Document', label: 'Une demande de document' },
  { value: 'Autre', label: 'Autre chose' },
];

export const CLAIM_PREFIX = 'Réclamation · ';

/** The subject a complaint is sent with: « Réclamation · Note · Examen de BD ». */
export function claimSubject(topic: string, title: string): string {
  return `${CLAIM_PREFIX}${topic} · ${title.trim()}`;
}

/**
 * Réclamations: the student tells the administration about a problem (a grade, an absence, a payment…). It goes to
 * the staff as a message of the messagerie, where the answer comes back; the list shows the ones sent.
 */
@Component({
  selector: 'edu-claims-page',
  imports: [FormsModule, RouterLink, ComboboxComponent, IconComponent],
  templateUrl: './claims.page.html',
})
export class ClaimsPage {
  private readonly api = inject(ApiService);

  protected readonly topics = CLAIM_TOPICS;
  protected readonly listDate = listDate;
  protected topic = '';
  protected title = '';
  protected details = '';
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sent = signal<string | null>(null);
  private readonly mails = signal<MailItem[] | null>(null);
  protected readonly claims = computed(() =>
    this.mails() === null ? null : this.mails()!.filter((m) => m.subject.startsWith(CLAIM_PREFIX)),
  );

  constructor() {
    this.load();
  }

  protected topicOf(m: MailItem): string {
    return m.subject.slice(CLAIM_PREFIX.length).split(' · ')[0] ?? '';
  }

  protected titleOf(m: MailItem): string {
    return m.subject.slice(CLAIM_PREFIX.length).split(' · ').slice(1).join(' · ');
  }

  protected submit(): void {
    if (!this.topic || !this.title.trim() || !this.details.trim() || this.sending()) {
      this.error.set('Choisissez le sujet, donnez un titre et expliquez le problème.');
      return;
    }
    this.sending.set(true);
    this.error.set(null);
    const subject = claimSubject(this.topic, this.title);
    const body = this.details.trim();
    this.api.post('/me/mail', { subject, body, targets: ['staff:all'], fileIds: [] }).subscribe({
      next: () => {
        this.sending.set(false);
        this.sent.set(subject);
        this.topic = '';
        this.title = '';
        this.details = '';
        this.load();
      },
      error: (e) => {
        this.sending.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  private load(): void {
    this.api.get<MailItem[]>('/me/mail', { box: 'sent' }).subscribe({
      next: (list) => this.mails.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
