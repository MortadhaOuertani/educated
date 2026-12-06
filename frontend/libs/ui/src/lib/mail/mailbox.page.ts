import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '@edu/core';
import { IconComponent } from '../icon/icon.component';
import { initialsOf } from '../shell/shell.model';
import { AttachmentsComponent } from './attachments.component';
import { CommTabsComponent } from './comm-tabs.component';
import { ReadersComponent } from './readers.component';
import { toHtml } from './rich-text.component';
import {
  Box,
  FileView,
  Mail,
  MailItem,
  ROLE_LABEL,
  Role,
  fileInfo,
  fileTone,
  listDate,
  longDate,
  norm,
  plural,
  sizeText,
} from './mail.model';

type RoleFilter = 'all' | Role;

/**
 * Messagerie, the same in the three portals: received, sent and draft messages on the left (searchable, filtered by
 * who wrote), the open one on the right with its recipients, attachments (images shown, videos playable, files to
 * download) and replies. "?box=sent" opens a box, "?open={id}" a message.
 */
@Component({
  selector: 'edu-mailbox-page',
  imports: [RouterLink, IconComponent, AttachmentsComponent, CommTabsComponent, ReadersComponent],
  templateUrl: './mailbox.page.html',
})
export class MailboxPage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  protected readonly box = signal<Box>('in');
  protected readonly lists = signal<Record<Box, MailItem[] | null>>({ in: null, sent: null, drafts: null });
  protected readonly q = signal('');
  protected readonly roleF = signal<RoleFilter>('all');
  protected readonly openId = signal<string | null>(null);
  protected readonly mail = signal<Mail | null>(null);
  protected readonly links = signal<Record<string, string>>({});
  protected readonly error = signal<string | null>(null);
  protected readonly toast = signal<string | null>(null);
  protected readonly replyOpen = signal(false);
  protected readonly replyText = signal('');
  protected readonly replyFiles = signal<FileView[]>([]);
  protected readonly busy = signal(false);

  protected readonly roleLabel = ROLE_LABEL;
  protected readonly initials = initialsOf;
  protected readonly listDate = listDate;
  protected readonly longDate = longDate;
  protected readonly tone = fileTone;
  protected readonly html = toHtml;

  protected readonly boxes = computed(() => {
    const l = this.lists();
    return [
      { id: 'in' as Box, label: 'Reçus', count: (l.in ?? []).filter((m) => m.unread).length },
      { id: 'sent' as Box, label: 'Envoyés', count: 0 },
      { id: 'drafts' as Box, label: 'Brouillons', count: (l.drafts ?? []).length },
    ];
  });

  protected readonly roleChips = computed(() => [
    { id: 'all' as RoleFilter, label: 'Tous' },
    { id: 'adm' as RoleFilter, label: 'Administration' },
    { id: 'ens' as RoleFilter, label: 'Enseignants' },
    { id: 'etu' as RoleFilter, label: 'Étudiants' },
  ]);

  protected readonly rows = computed(() => {
    const list = this.lists()[this.box()];
    if (!list) {
      return null;
    }
    const q = norm(this.q().trim());
    return list.filter(
      (m) =>
        (this.roleF() === 'all' || m.whoRole === this.roleF()) &&
        (!q || norm(m.who + ' ' + m.subject + ' ' + m.snippet).includes(q)),
    );
  });

  protected readonly images = computed(() => (this.mail()?.attachments ?? []).filter((f) => fileInfo(f).kind === 'image'));
  protected readonly videos = computed(() => (this.mail()?.attachments ?? []).filter((f) => fileInfo(f).kind === 'video'));
  protected readonly docs = computed(() => (this.mail()?.attachments ?? []).filter((f) => fileInfo(f).kind === 'file'));

  constructor() {
    (['in', 'sent', 'drafts'] as Box[]).forEach((b) => this.load(b));
    // The top bar's messages menu links here with ?open={id}, also while the page is open.
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        const box = params.get('box');
        if (box === 'sent' || box === 'drafts' || box === 'in') {
          this.box.set(box);
        }
        const open = params.get('open');
        if (open && open !== this.openId()) {
          this.box.set('in');
          this.open(open);
        }
      });
  }

  protected pickBox(b: Box): void {
    this.box.set(b);
    this.roleF.set('all');
  }

  protected open(id: string): void {
    this.openId.set(id);
    this.replyOpen.set(false);
    this.replyText.set('');
    this.replyFiles.set([]);
    this.api.get<Mail>('/me/mail/' + id).subscribe({
      next: (m) => {
        this.mail.set(m);
        this.markRead(id);
        [...m.attachments, ...m.replies.flatMap((r) => r.attachments)]
          .filter((f) => fileInfo(f).kind !== 'file')
          .forEach((f) => this.link(f.id));
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected rowLabel(m: MailItem): string {
    return `${m.unread ? 'Non lu, ' : ''}${m.who}, ${m.subject}, ${listDate(m.date)}`;
  }

  protected fileMeta(f: FileView): string {
    return fileInfo(f).label + ' · ' + sizeText(f.size);
  }

  protected tag(f: FileView): string {
    return fileInfo(f).tag;
  }

  protected attTitle(m: Mail): string {
    return 'Pièces jointes · ' + m.attachments.length;
  }

  protected recipientsText(m: MailItem): string {
    const to = plural(m.recipients, 'destinataire', 'destinataires');
    return m.box === 'sent' && m.read !== undefined ? `${to} · ${m.read} lu${m.read > 1 ? 's' : ''}` : to;
  }

  /** Opens a file in a new tab (a short-lived link). */
  protected download(f: FileView): void {
    this.api.get<{ url: string }>('/me/mail/files/' + f.id).subscribe({
      next: (l) => window.open(l.url, '_blank', 'noopener'),
      error: (e) => this.toast.set(errorMessage(e)),
    });
  }

  protected deleteDraft(m: Mail): void {
    this.api.delete<void>('/me/mail/drafts/' + m.id).subscribe({
      next: () => {
        this.mail.set(null);
        this.openId.set(null);
        this.load('drafts');
        this.toast.set('Brouillon supprimé.');
      },
      error: (e) => this.toast.set(errorMessage(e)),
    });
  }

  protected resume(m: Mail): void {
    void this.router.navigate(['/messages/nouveau'], { queryParams: { draft: m.id } });
  }

  protected sendReply(event: Event): void {
    event.preventDefault();
    const m = this.mail();
    if (!m || !this.replyText().trim() || this.busy()) {
      return;
    }
    this.busy.set(true);
    const subject = m.subject.startsWith('Re : ') ? m.subject : 'Re : ' + m.subject;
    this.api
      .post<unknown>('/me/mail', {
        subject,
        body: this.replyText(),
        fileIds: this.replyFiles().map((f) => f.id),
        replyToId: m.id,
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.toast.set('Réponse envoyée à ' + m.fromName + '.');
          this.load('sent');
          this.open(m.id);
        },
        error: (e) => {
          this.busy.set(false);
          this.toast.set(errorMessage(e));
        },
      });
  }

  private load(b: Box): void {
    this.api.get<MailItem[]>('/me/mail', { box: b }).subscribe({
      next: (list) => this.lists.update((l) => ({ ...l, [b]: list })),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private markRead(id: string): void {
    this.lists.update((l) => ({ ...l, in: (l.in ?? []).map((m) => (m.id === id ? { ...m, unread: false } : m)) }));
  }

  private link(fileId: string): void {
    if (this.links()[fileId]) {
      return;
    }
    this.api.get<{ url: string }>('/me/mail/files/' + fileId).subscribe({
      next: (l) => this.links.update((all) => ({ ...all, [fileId]: l.url })),
      error: () => undefined,
    });
  }
}
