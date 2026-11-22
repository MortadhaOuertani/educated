import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ApiService, LiveChatMessage, LiveService, SessionService, errorMessage } from '@edu/core';
import {
  CONTACT_KIND,
  ChatMessage,
  Contact,
  Conversation,
  InboxItem,
  MESSAGE_CATEGORY,
  sortConversations,
  withLastMessage,
  withMessage,
} from './messages.model';

/**
 * Messages: what the establishment sent, and one-to-one discussions. The same in the three portals.
 * New discussion messages arrive live (LiveService): no reload needed.
 */
@Component({
  selector: 'edu-messages-page',
  imports: [DatePipe, FormsModule],
  templateUrl: './messages.page.html',
})
export class MessagesPage {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly live = inject(LiveService);

  protected readonly kindLabel = CONTACT_KIND;
  protected readonly categoryLabel = MESSAGE_CATEGORY;
  protected readonly tab = signal<'discussions' | 'inbox'>('discussions');
  protected readonly inbox = signal<InboxItem[]>([]);
  protected readonly conversations = signal<Conversation[]>([]);
  protected readonly contacts = signal<Contact[]>([]);
  protected readonly selected = signal<Conversation | null>(null);
  protected readonly chat = signal<ChatMessage[]>([]);
  protected readonly loading = signal(true);
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Discussions with a message that arrived while another discussion was open. */
  protected readonly unreadConversations = signal<string[]>([]);

  protected readonly sortedConversations = computed(() => sortConversations(this.conversations()));
  protected readonly unreadInbox = computed(() => this.inbox().filter((m) => !m.readAt).length);
  protected readonly myUserId = computed(() => this.session.me()?.userId ?? null);

  protected draft = '';
  protected newContactId = '';

  constructor() {
    this.live.chatMessages.pipe(takeUntilDestroyed()).subscribe((message) => this.receive(message));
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

  protected open(conversation: Conversation): void {
    this.selected.set(conversation);
    this.unreadConversations.update((ids) => ids.filter((id) => id !== conversation.id));
    this.draft = '';
    this.loadChat(conversation.id);
  }

  protected startConversation(): void {
    if (!this.newContactId) {
      return;
    }
    this.api.post<Conversation>('/me/conversations', { userId: this.newContactId }).subscribe({
      next: (conversation) => {
        this.newContactId = '';
        this.conversations.update((list) =>
          list.some((c) => c.id === conversation.id) ? list : [conversation, ...list],
        );
        this.open(conversation);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected send(): void {
    const conversation = this.selected();
    const content = this.draft.trim();
    if (!conversation || !content) {
      return;
    }
    this.sending.set(true);
    this.api.post<ChatMessage>(`/me/conversations/${conversation.id}/messages`, { content }).subscribe({
      next: (message) => {
        this.chat.update((list) => withMessage(list, message));
        this.draft = '';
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
      next: (updated) => this.inbox.update((list) => list.map((m) => (m.id === updated.id ? updated : m))),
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
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.loading.set(false);
      },
    });
  }

  private loadChat(conversationId: string): void {
    this.api.get<ChatMessage[]>(`/me/conversations/${conversationId}/messages`).subscribe({
      next: (messages) => this.chat.set(messages),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
