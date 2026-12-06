import { DatePipe } from '@angular/common';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService, LiveService, SessionService, errorMessage } from '@edu/core';
import { EnrollmentService } from '../../shared/enrollment.service';
import { ComboboxComponent, FileView, IconComponent, Mail, MailItem, initialsOf, listDate, longDate, toHtml } from '@edu/ui';

interface Conversation {
  id: string;
  title: string | null;
  lastMessageAt: string | null;
  otherUserId: string | null;
  otherName: string | null;
}

interface ChatMessage {
  id: string;
  senderUserId: string;
  content: string;
  sentAt: string;
}

interface Contact {
  userId: string;
  name: string;
  kind: string;
}

type Tab = 'school' | 'chat';

/**
 * Messagerie of the student, in two tabs:
 * - « Établissement »: what the school sends (announcements, reminders) to read, without replying;
 * - « Conversations »: discussions with teachers and classmates, live.
 * "?tab=chat" opens the conversations, "?open={id}" a message of the school.
 */
@Component({
  selector: 'edu-messaging-page',
  imports: [DatePipe, IconComponent, ComboboxComponent],
  templateUrl: './messaging.page.html',
})
export class MessagingPage {
  /** Not enrolled this year: the messagerie is closed. */
  protected readonly enrollment = inject(EnrollmentService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  protected readonly tab = signal<Tab>('school');
  protected readonly error = signal<string | null>(null);
  protected readonly initials = initialsOf;
  protected readonly listDate = listDate;
  protected readonly longDate = longDate;
  protected readonly html = toHtml;

  // ---- Établissement
  protected readonly mails = signal<MailItem[] | null>(null);
  protected readonly unread = computed(() => (this.mails() ?? []).filter((m) => m.unread).length);
  protected readonly openMail = signal<Mail | null>(null);
  protected readonly openMailId = signal<string | null>(null);

  // ---- Conversations
  protected readonly conversations = signal<Conversation[] | null>(null);
  protected readonly openChat = signal<Conversation | null>(null);
  protected readonly messages = signal<ChatMessage[] | null>(null);
  protected readonly contacts = signal<Contact[]>([]);
  protected readonly starting = signal(false);
  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected newContact = '';
  private readonly thread = viewChild<ElementRef<HTMLElement>>('thread');
  protected readonly me = computed(() => this.session.me()?.userId ?? '');

  /** The messages of the open discussion by day, then by sender (bubbles stacked). */
  protected readonly days = computed(() => {
    const out: { day: string; groups: { mine: boolean; items: ChatMessage[] }[] }[] = [];
    for (const m of this.messages() ?? []) {
      const day = m.sentAt.slice(0, 10);
      let d = out[out.length - 1];
      if (!d || d.day !== day) {
        d = { day, groups: [] };
        out.push(d);
      }
      const mine = m.senderUserId === this.me();
      const g = d.groups[d.groups.length - 1];
      if (g && g.mine === mine) {
        g.items.push(m);
      } else {
        d.groups.push({ mine, items: [m] });
      }
    }
    return out;
  });

  constructor() {
    const query = inject(ActivatedRoute).snapshot.queryParamMap;
    if (query.get('tab') === 'chat') {
      this.tab.set('chat');
    }
    this.loadMails(query.get('open'));
    this.loadConversations();
    this.api.get<Contact[]>('/me/contacts').subscribe({
      next: (list) => this.contacts.set(list),
      error: () => this.contacts.set([]),
    });
    // A new message arrives live: shown in the open discussion, otherwise its discussion moves up the list.
    inject(LiveService)
      .chatMessages.pipe(takeUntilDestroyed())
      .subscribe((m) => {
        if (this.openChat()?.id === m.conversationId) {
          this.messages.update((list) => (list && !list.some((x) => x.id === m.id) ? [...list, m] : list));
          this.scrollDown();
        }
        this.loadConversations();
      });
  }

  protected pick(tab: Tab): void {
    this.tab.set(tab);
    void this.router.navigate([], { queryParams: { tab: tab === 'chat' ? 'chat' : null }, replaceUrl: true });
  }

  // ---- Établissement

  protected readMail(id: string): void {
    this.openMailId.set(id);
    this.api.get<Mail>('/me/mail/' + id).subscribe({
      next: (m) => {
        this.openMail.set(m);
        this.mails.update((list) => list?.map((x) => (x.id === id ? { ...x, unread: false } : x)) ?? null);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected download(f: FileView): void {
    this.api.get<{ url: string }>('/me/mail/files/' + f.id).subscribe({
      next: (l) => window.open(l.url, '_blank', 'noopener'),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  // ---- Conversations

  protected openConversation(c: Conversation): void {
    this.openChat.set(c);
    this.messages.set(null);
    this.api.get<ChatMessage[]>(`/me/conversations/${c.id}/messages`).subscribe({
      next: (list) => {
        this.messages.set(list);
        this.scrollDown();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected startConversation(): void {
    if (!this.newContact) {
      return;
    }
    this.api.post<Conversation>('/me/conversations', { userId: this.newContact }).subscribe({
      next: (c) => {
        this.starting.set(false);
        this.newContact = '';
        this.loadConversations();
        this.openConversation(c);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected send(event?: Event): void {
    event?.preventDefault();
    const chat = this.openChat();
    const content = this.draft().trim();
    if (!chat || !content || this.sending()) {
      return;
    }
    this.sending.set(true);
    this.api.post<ChatMessage>(`/me/conversations/${chat.id}/messages`, { content }).subscribe({
      next: (m) => {
        this.sending.set(false);
        this.draft.set('');
        this.messages.update((list) => (list && !list.some((x) => x.id === m.id) ? [...list, m] : list));
        this.scrollDown();
        this.loadConversations();
      },
      error: (e) => {
        this.sending.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      this.send(event);
    }
  }

  protected nameOf(c: Conversation): string {
    return c.otherName ?? c.title ?? 'Discussion';
  }

  protected dayLabel(day: string): string {
    return new Date(day + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  private loadMails(open: string | null): void {
    this.api.get<MailItem[]>('/me/mail', { box: 'in' }).subscribe({
      next: (list) => {
        this.mails.set(list);
        const first = open ?? (window.innerWidth > 900 ? list[0]?.id : null);
        if (first) {
          this.readMail(first);
        }
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadConversations(): void {
    this.api.get<Conversation[]>('/me/conversations').subscribe({
      next: (list) =>
        this.conversations.set(
          [...list].sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? '')),
        ),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private scrollDown(): void {
    setTimeout(() => {
      const el = this.thread()?.nativeElement;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    });
  }
}
