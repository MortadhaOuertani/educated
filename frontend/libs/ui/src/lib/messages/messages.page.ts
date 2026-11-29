import { DatePipe } from '@angular/common';
import { Component, ElementRef, afterRenderEffect, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService, LiveChatMessage, LiveService, SessionService, errorMessage } from '@edu/core';
import { IconComponent } from '../icon/icon.component';
import { ModalComponent } from '../modal/modal.component';
import { initialsOf, timeAgo, toneOf } from '../shell/shell.model';
import {
  CONTACT_KIND,
  ChatMessage,
  Contact,
  Conversation,
  InboxItem,
  MESSAGE_CATEGORY,
  groupChat,
  plainText,
  sortConversations,
  withLastMessage,
  withMessage,
} from './messages.model';

/** What the list shows: everything, the discussions, what the establishment sent, or only what is unread. */
type Filter = 'all' | 'discussions' | 'inbox' | 'unread';

/** One line of the list: a discussion or a message from the establishment, newest first. */
type ListItem =
  | {
      kind: 'discussion';
      id: string;
      title: string;
      detail: string;
      at: string | null;
      unread: boolean;
      item: Conversation;
    }
  | { kind: 'inbox'; id: string; title: string; detail: string; at: string | null; unread: boolean; item: InboxItem };

/**
 * Messages, the same in the three portals: one inbox with the discussions and what the establishment sent, searchable
 * and filtered by chips; the open item on the right. A discussion reads day by day, messages from the same person
 * stacked; Entrée sends, Maj+Entrée goes to the next line. New messages arrive live (LiveService).
 * "?discussion=<id>" in the address opens that discussion (the messages menu of the top bar links there).
 */
@Component({
  selector: 'edu-messages-page',
  imports: [DatePipe, FormsModule, IconComponent, ModalComponent],
  templateUrl: './messages.page.html',
})
export class MessagesPage {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly live = inject(LiveService);

  protected readonly kindLabel = CONTACT_KIND;
  protected readonly categoryLabel = MESSAGE_CATEGORY;
  protected readonly initials = initialsOf;
  protected readonly tone = toneOf;
  protected readonly ago = timeAgo;

  protected readonly inbox = signal<InboxItem[]>([]);
  protected readonly conversations = signal<Conversation[]>([]);
  protected readonly contacts = signal<Contact[]>([]);
  protected readonly selected = signal<Conversation | null>(null);
  /** The establishment message open on the right (instead of a discussion). */
  protected readonly reading = signal<InboxItem | null>(null);
  protected readonly chat = signal<ChatMessage[]>([]);
  protected readonly chatLoading = signal(false);
  protected readonly loading = signal(true);
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Discussions with a message that arrived while another discussion was open. */
  protected readonly unreadConversations = signal<string[]>([]);

  protected readonly filter = signal<Filter>('all');
  protected readonly search = signal('');
  protected readonly composing = signal(false);
  protected readonly contactSearch = signal('');

  protected readonly myUserId = computed(() => this.session.me()?.userId ?? null);
  protected readonly unreadInbox = computed(() => this.inbox().filter((m) => !m.readAt).length);
  protected readonly days = computed(() => groupChat(this.chat(), this.myUserId()));
  /** The other person's kind (Enseignant, Apprenant, Administration), from the contacts. */
  protected readonly kindOf = computed(() => Object.fromEntries(this.contacts().map((c) => [c.userId, c.kind])));

  protected readonly items = computed<ListItem[]>(() => {
    const unread = this.unreadConversations();
    const discussions: ListItem[] = sortConversations(this.conversations()).map((c) => ({
      kind: 'discussion',
      id: c.id,
      title: c.otherName ?? 'Discussion',
      detail: this.kindLabel[this.kindOf()[c.otherUserId ?? ''] ?? ''] ?? 'Discussion',
      at: c.lastMessageAt,
      unread: unread.includes(c.id),
      item: c,
    }));
    const messages: ListItem[] = this.inbox().map((m) => ({
      kind: 'inbox',
      id: m.id,
      title: m.subject,
      detail: this.categoryLabel[m.category] ?? m.category,
      at: m.sentAt,
      unread: !m.readAt,
      item: m,
    }));
    return [...discussions, ...messages].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  });

  protected readonly counts = computed(() => {
    const items = this.items();
    return {
      all: items.length,
      discussions: items.filter((i) => i.kind === 'discussion').length,
      inbox: items.filter((i) => i.kind === 'inbox').length,
      unread: items.filter((i) => i.unread).length,
    };
  });

  protected readonly shownItems = computed(() => {
    const words = plainText(this.search()).split(/\s+/).filter(Boolean);
    const filter = this.filter();
    return this.items().filter((i) => {
      const kept =
        filter === 'all' ||
        (filter === 'unread' && i.unread) ||
        (filter === 'discussions' && i.kind === 'discussion') ||
        (filter === 'inbox' && i.kind === 'inbox');
      const text = plainText(`${i.title} ${i.detail} ${i.kind === 'inbox' ? (i.item.body ?? '') : ''}`);
      return kept && words.every((w) => text.includes(w));
    });
  });

  protected readonly shownContacts = computed(() => {
    const words = plainText(this.contactSearch()).split(/\s+/).filter(Boolean);
    return this.contacts().filter((c) => {
      const text = plainText(`${c.name} ${this.kindLabel[c.kind] ?? ''}`);
      return words.every((w) => text.includes(w));
    });
  });

  protected readonly filters: { value: Filter; label: string }[] = [
    { value: 'all', label: 'Tout' },
    { value: 'unread', label: 'Non lus' },
    { value: 'discussions', label: 'Discussions' },
    { value: 'inbox', label: 'Établissement' },
  ];

  private readonly thread = viewChild<ElementRef<HTMLElement>>('thread');
  private readonly composer = viewChild<ElementRef<HTMLTextAreaElement>>('composer');

  /** The discussion asked for in the address, opened once the discussions are loaded. */
  private wanted: string | null = null;

  protected draft = '';

  constructor() {
    this.live.chatMessages.pipe(takeUntilDestroyed()).subscribe((message) => this.receive(message));
    inject(ActivatedRoute, { optional: true })
      ?.queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.wanted = params.get('discussion');
        this.openWanted();
      });
    // The thread stays scrolled to its last message when messages arrive or another discussion opens.
    afterRenderEffect(() => {
      this.chat();
      const thread = this.thread()?.nativeElement;
      if (thread) {
        thread.scrollTop = thread.scrollHeight;
      }
    });
    this.loadConversations();
    this.api.get<InboxItem[]>('/me/messages').subscribe({
      next: (items) => this.inbox.set(items),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<Contact[]>('/me/contacts').subscribe({
      next: (items) => this.contacts.set(items),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected openItem(item: ListItem): void {
    if (item.kind === 'discussion') {
      this.open(item.item);
    } else {
      this.read(item.item);
    }
  }

  protected isOpen(item: ListItem): boolean {
    return item.kind === 'discussion' ? this.selected()?.id === item.id : this.reading()?.id === item.id;
  }

  protected open(conversation: Conversation): void {
    this.reading.set(null);
    this.selected.set(conversation);
    this.unreadConversations.update((ids) => ids.filter((id) => id !== conversation.id));
    this.draft = '';
    this.loadChat(conversation.id);
  }

  /** Opens an establishment message; opening it marks it as read. */
  protected read(message: InboxItem): void {
    this.selected.set(null);
    this.reading.set(message);
    if (!message.readAt) {
      this.markRead(message);
    }
  }

  /** Back to the list (phones show either the list or the open item). */
  protected closeItem(): void {
    this.selected.set(null);
    this.reading.set(null);
  }

  protected startCompose(): void {
    this.contactSearch.set('');
    this.composing.set(true);
  }

  protected startConversation(contact: Contact): void {
    this.api.post<Conversation>('/me/conversations', { userId: contact.userId }).subscribe({
      next: (conversation) => {
        this.composing.set(false);
        this.conversations.update((list) =>
          list.some((c) => c.id === conversation.id) ? list : [conversation, ...list],
        );
        this.open(conversation);
        setTimeout(() => this.composer()?.nativeElement.focus());
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  /** Entrée sends; Maj+Entrée goes to the next line. */
  protected onComposerKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send();
    }
  }

  /** The composer grows with its text, up to a few lines. */
  protected autoSize(textarea: HTMLTextAreaElement): void {
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
  }

  protected send(): void {
    const conversation = this.selected();
    const content = this.draft.trim();
    if (!conversation || !content || this.sending()) {
      return;
    }
    this.sending.set(true);
    this.api.post<ChatMessage>(`/me/conversations/${conversation.id}/messages`, { content }).subscribe({
      next: (message) => {
        this.chat.update((list) => withMessage(list, message));
        this.draft = '';
        const composer = this.composer()?.nativeElement;
        if (composer) {
          composer.style.height = 'auto';
        }
        this.sending.set(false);
        this.loadConversations();
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.sending.set(false);
      },
    });
  }

  protected markRead(message: InboxItem): void {
    this.api.post<InboxItem>(`/me/messages/${message.id}/read`, {}).subscribe({
      next: (updated) => {
        this.inbox.update((list) => list.map((m) => (m.id === updated.id ? updated : m)));
        if (this.reading()?.id === updated.id) {
          this.reading.set(updated);
        }
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  /** A message arrived live: show it in the open discussion, or mark its discussion as unread. */
  private receive(message: LiveChatMessage): void {
    const { conversationId, ...chatMessage } = message;
    if (this.selected()?.id === conversationId) {
      this.chat.update((list) => withMessage(list, chatMessage));
    } else if (message.senderUserId !== this.myUserId()) {
      this.unreadConversations.update((ids) => (ids.includes(conversationId) ? ids : [...ids, conversationId]));
    }
    const updated = withLastMessage(this.conversations(), conversationId, message.sentAt);
    if (updated) {
      this.conversations.set(updated);
    } else {
      this.loadConversations();
    }
  }

  private loadConversations(): void {
    this.api.get<Conversation[]>('/me/conversations').subscribe({
      next: (list) => {
        this.conversations.set(list);
        this.loading.set(false);
        this.openWanted();
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.loading.set(false);
      },
    });
  }

  private openWanted(): void {
    const conversation = this.conversations().find((c) => c.id === this.wanted);
    if (conversation) {
      this.wanted = null;
      this.open(conversation);
    }
  }

  private loadChat(conversationId: string): void {
    this.chatLoading.set(true);
    this.chat.set([]);
    this.api.get<ChatMessage[]>(`/me/conversations/${conversationId}/messages`).subscribe({
      next: (messages) => {
        this.chat.set(messages);
        this.chatLoading.set(false);
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.chatLoading.set(false);
      },
    });
  }
}
