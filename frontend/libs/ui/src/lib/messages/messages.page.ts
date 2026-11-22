import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, SessionService, errorMessage } from '@edu/core';
import {
  CONTACT_KIND,
  ChatMessage,
  Contact,
  Conversation,
  InboxItem,
  MESSAGE_CATEGORY,
  sortConversations,
} from './messages.model';

/** Messages: what the establishment sent, and one-to-one discussions. The same in the three portals. */
@Component({
  selector: 'edu-messages-page',
  imports: [DatePipe, FormsModule],
  templateUrl: './messages.page.html',
})
export class MessagesPage {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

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

  protected readonly sortedConversations = computed(() => sortConversations(this.conversations()));
  protected readonly unreadInbox = computed(() => this.inbox().filter((m) => !m.readAt).length);
  protected readonly myUserId = computed(() => this.session.me()?.userId ?? null);

  protected draft = '';
  protected newContactId = '';

  constructor() {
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
        this.chat.update((list) => [...list, message]);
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
