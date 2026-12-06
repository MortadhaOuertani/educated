import { DatePipe, KeyValuePipe } from '@angular/common';
import { Router } from '@angular/router';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService, LiveService, errorMessage } from '@edu/core';
import { IconComponent } from '../icon/icon.component';
import { timeAgo } from '../shell/shell.model';
import {
  NOTIFICATION_ICON,
  NOTIFICATION_TYPE,
  NotificationItem,
  Preference,
  isShown,
  notificationLink,
  dayGroup,
  portalPages,
} from './notifications.model';

/**
 * Notifications, newest first and grouped by day (all, or the unread ones only), and the choice of which kinds to
 * receive; the same in the three portals.
 */
@Component({
  selector: 'edu-notifications-page',
  imports: [DatePipe, KeyValuePipe, IconComponent],
  templateUrl: './notifications.page.html',
})
export class NotificationsPage {
  private readonly api = inject(ApiService);
  /** This portal's pages, to open a notification without a link of its own on the right one. */
  private readonly router = inject(Router);
  private readonly pages = portalPages(this.router.config);

  protected readonly typeLabel = NOTIFICATION_TYPE;
  protected readonly notifications = signal<NotificationItem[]>([]);
  protected readonly icons = NOTIFICATION_ICON;
  protected readonly ago = timeAgo;
  protected readonly onlyUnread = signal(false);
  /** The notifications shown, under their day heading. */
  protected readonly groups = computed(() => {
    const groups: { label: string; items: NotificationItem[] }[] = [];
    for (const n of this.notifications()) {
      if (this.onlyUnread() && n.readAt) {
        continue;
      }
      const label = dayGroup(n.createdAt);
      const last = groups[groups.length - 1];
      if (last?.label === label) {
        last.items.push(n);
      } else {
        groups.push({ label, items: [n] });
      }
    }
    return groups;
  });
  protected readonly preferences = signal<Preference[]>([]);
  protected readonly unread = signal(0);
  protected readonly loading = signal(true);
  protected readonly showSettings = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Keeps the label map in its written order in the template (KeyValuePipe sorts by key otherwise). */
  protected readonly keepOrder = () => 0;

  /** Where a notification leads in this portal, or null. */
  protected linkOf(n: NotificationItem): string | null {
    return notificationLink(n, this.pages);
  }

  /** Opens the notification's page (its link may carry a query, "/etats?mois=2026-11"), marking it read. */
  protected open(event: Event, n: NotificationItem, link: string): void {
    event.preventDefault();
    if (!n.readAt) {
      this.markRead(n);
    }
    void this.router.navigateByUrl(link);
  }

  constructor() {
    // A notification created while the page is open appears at the top, without reloading.
    inject(LiveService)
      .notifications.pipe(takeUntilDestroyed())
      .subscribe(({ id, type, title, body, link, targetType, targetId, createdAt }) =>
        this.notifications.update((list) => [
          { id, type, title, body, link, targetType, targetId, createdAt, readAt: null },
          ...list,
        ]),
      );
    this.load();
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
