import { DatePipe, KeyValuePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ApiService, errorMessage } from '@edu/core';
import { NOTIFICATION_TYPE, NewsItem, NotificationItem, Preference, isShown } from './notifications.model';

/** Notifications, news and the choice of which notifications to receive, the same in the three portals. */
@Component({
  selector: 'edu-notifications-page',
  imports: [DatePipe, KeyValuePipe],
  templateUrl: './notifications.page.html',
})
export class NotificationsPage {
  private readonly api = inject(ApiService);

  protected readonly typeLabel = NOTIFICATION_TYPE;
  protected readonly notifications = signal<NotificationItem[]>([]);
  protected readonly news = signal<NewsItem[]>([]);
  protected readonly preferences = signal<Preference[]>([]);
  protected readonly unread = signal(0);
  protected readonly loading = signal(true);
  protected readonly showSettings = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Keeps the label map in its written order in the template (KeyValuePipe sorts by key otherwise). */
  protected readonly keepOrder = () => 0;

  constructor() {
    this.load();
    this.api.get<NewsItem[]>('/me/news').subscribe({
      next: (news) => this.news.set(news),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<Preference[]>('/me/notification-preferences').subscribe({
      next: (list) => this.preferences.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected shown(type: string): boolean {
    return isShown(this.preferences(), type);
  }

  protected setShown(type: string, inApp: boolean): void {
    const body = { type, inApp, push: false, email: false, sms: false };
    this.api.put<Preference>('/me/notification-preferences', body).subscribe({
      next: (saved) => this.preferences.update((list) => [...list.filter((p) => p.type !== saved.type), saved]),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected markRead(item: NotificationItem): void {
    this.api.post(`/me/notifications/${item.id}/read`, {}).subscribe({
      next: () => this.load(),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected markAllRead(): void {
    this.api.post('/me/notifications/read-all', {}).subscribe({
      next: () => this.load(),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private load(): void {
    this.api.get<NotificationItem[]>('/me/notifications').subscribe({
      next: (list) => {
        this.notifications.set(list);
        this.unread.set(list.filter((n) => !n.readAt).length);
        this.loading.set(false);
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.loading.set(false);
      },
    });
  }
}
