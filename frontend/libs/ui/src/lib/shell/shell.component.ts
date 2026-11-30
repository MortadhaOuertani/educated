import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ActivatedRouteSnapshot,
  IsActiveMatchOptions,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { ApiService, LiveNotification, LiveService, SessionService } from '@edu/core';
import { filter } from 'rxjs';
import { ConfirmHostComponent } from '../confirm/confirm-host.component';
import { IconComponent } from '../icon/icon.component';
import { ThemeService } from '../theme/theme.service';
import { Conversation, InboxItem } from '../messages/messages.model';
import { NotificationItem } from '../notifications/notifications.model';
import { NavGroup, NavItem, bottomBarItems, groupOfUrl, initialsOf, timeAgo } from './shell.model';

const HOME_ACTIVE: IsActiveMatchOptions = {
  paths: 'exact',
  queryParams: 'ignored',
  fragment: 'ignored',
  matrixParams: 'ignored',
};
/** How long a notification pop-up stays on screen. */
const TOAST_MS = 6000;
const SECTION_ACTIVE: IsActiveMatchOptions = { ...HOME_ACTIVE, paths: 'subset' };
/** Where the open / closed state of the side menu is remembered on this browser. */
const COLLAPSED_KEY = 'edu-nav-collapsed';

/** Lower case and without accents, so "creneaux" finds "Créneaux horaires". */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Page frame shared by the three portals.
 * - With `navGroups` (back office): one side menu in sections, one per module, each with its screens listed under
 *   its title (Administration: Paramétrage, Rôles, Utilisateurs).
 * - With `navItems` only (student, teacher): one side menu of screens.
 * Either way the menu closes down to its icons.
 * The top bar holds the menu button, where the page sits (module › page), a search over the screens (Ctrl K),
 * whatever the portal projects with the `eduTopbar` attribute (the academic year), the theme, the messages and
 * notifications menus (popovers listing the latest ones, with links to the full pages), and the person.
 * On phones a bottom bar holds the main sections.
 */
@Component({
  selector: 'edu-shell',
  imports: [RouterLink, RouterLinkActive, IconComponent, NgTemplateOutlet, ConfirmHostComponent],
  templateUrl: './shell.component.html',
  host: { '(document:keydown)': 'onKeydown($event)' },
})
export class ShellComponent {
  readonly title = input.required<string>();
  readonly navItems = input<NavItem[]>([]);
  /** Modules of the back office; when given, they replace `navItems` in the menu. */
  readonly navGroups = input<NavGroup[]>([]);

  protected readonly session = inject(SessionService);
  protected readonly theme = inject(ThemeService);
  protected readonly establishment = computed(() => {
    const list = this.session.establishments();
    return list.find((e) => e.id === this.session.selectedEstablishmentId()) ?? list[0] ?? null;
  });
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly live = inject(LiveService);

  protected readonly menuOpen = signal(false);
  /** The side menu is closed: only the rail (back office) or the icons (other portals) stay. */
  protected readonly collapsed = signal(readCollapsed());
  private readonly url = signal('/');
  protected readonly grouped = computed(() => this.navGroups().length > 0);
  protected readonly allItems = computed(() =>
    this.grouped() ? this.navGroups().flatMap((group) => group.items) : this.navItems(),
  );
  /** The module of the current page; its screens fill the menu panel. */
  protected readonly currentGroup = computed(() => groupOfUrl(this.navGroups(), this.url()) ?? this.navGroups()[0]);

  protected readonly searchDialog = viewChild<ElementRef<HTMLDialogElement>>('searchDialog');
  private readonly notificationsMenu = viewChild<ElementRef<HTMLElement>>('notificationsMenu');
  protected readonly query = signal('');
  protected readonly highlighted = signal(0);
  /** The screens matching the search, with the module they belong to. */
  protected readonly results = computed(() => {
    const words = plain(this.query()).split(/\s+/).filter(Boolean);
    const groups: NavGroup[] = this.grouped()
      ? this.navGroups()
      : [{ label: this.title(), icon: 'grid', items: this.navItems() }];
    return groups
      .flatMap((group) => group.items.map((item) => ({ item, group: group.label })))
      .filter(({ item, group }) => words.every((word) => plain(item.label + ' ' + group).includes(word)))
      .slice(0, 12);
  });
  protected readonly pageTitle = signal('');
  protected readonly unread = signal(0);
  protected readonly ago = timeAgo;
  protected readonly initialsOf = initialsOf;
  /** The latest notifications, loaded when the bell menu opens; null until then. */
  protected readonly notifications = signal<NotificationItem[] | null>(null);
  /** The latest discussions, loaded when the messages menu opens; null until then. */
  protected readonly conversations = signal<Conversation[] | null>(null);
  /** What the establishment sent (only the unread ones are listed in the menu). */
  protected readonly inbox = signal<InboxItem[]>([]);
  protected readonly unreadInbox = computed(() => this.inbox().filter((m) => !m.readAt));
  /** Discussions with a message that arrived live since the person last looked. */
  protected readonly unreadChats = signal<string[]>([]);
  protected readonly unreadMessages = computed(() => this.unreadInbox().length + this.unreadChats().length);
  /** Pop-ups of the notifications that just arrived (at most three, each shown for a few seconds). */
  protected readonly toasts = signal<LiveNotification[]>([]);
  protected readonly bottomItems = computed(() => bottomBarItems(this.allItems()));
  protected readonly initials = computed(() => initialsOf(this.session.displayName()));

  /** The theme last saved on the account (LIGHT, DARK or SYSTEM); null until the person is signed in. */
  private savedTheme: string | null = null;

  constructor() {
    // Page alerts float at the top right and a success fades out (components/_message.scss). Angular keeps the same
    // element when the message text changes, so the animation is restarted for each new message.
    const host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const observer = new MutationObserver((changes) => {
        for (const change of changes) {
          const node = change.target instanceof Element ? change.target : change.target.parentElement;
          const alert = node?.closest('p.edu-success[role="status"], p.edu-error[role="alert"]');
          alert?.getAnimations?.().forEach((a) => {
            a.cancel();
            a.play();
          });
        }
      });
      observer.observe(host, { characterData: true, childList: true, subtree: true });
      destroyRef.onDestroy(() => observer.disconnect());
    });
    // Light or dark mode follows the account: the saved choice is applied on sign-in, a new choice is saved.
    effect(() => {
      const wanted = this.theme.theme() === 'dark' ? 'DARK' : 'LIGHT';
      if (this.session.status() !== 'ready') {
        return;
      }
      const me = untracked(() => this.session.me());
      if (!me?.theme) {
        return;
      }
      if (this.savedTheme === null) {
        this.savedTheme = me.theme;
        if (me.theme !== 'SYSTEM' && me.theme !== wanted) {
          untracked(() => this.theme.set(me.theme === 'DARK' ? 'dark' : 'light'));
        }
        return;
      }
      if (wanted !== this.savedTheme) {
        this.savedTheme = wanted;
        const preferences = { theme: wanted, displayDensity: me.displayDensity, preferredLocale: me.preferredLocale };
        this.api.put('/me/preferences', preferences).subscribe({ error: () => undefined });
      }
    });
    // The live connection opens once the person is signed in, and stays open while the portal is open.
    effect(() => {
      if (this.session.status() === 'ready') {
        this.live.start();
        untracked(() => this.loadInbox());
      }
    });
    this.live.notifications.pipe(takeUntilDestroyed()).subscribe((notification) => {
      this.unread.update((count) => count + 1);
      this.toasts.update((list) => [notification, ...list].slice(0, 3));
      setTimeout(() => this.closeToast(notification.id), TOAST_MS);
    });
    // A discussion message from someone else marks its discussion as unread, unless the messages page is open.
    this.live.chatMessages.pipe(takeUntilDestroyed()).subscribe((message) => {
      const mine = message.senderUserId === this.session.me()?.userId;
      if (!mine && !this.url().startsWith('/messages')) {
        this.unreadChats.update((ids) =>
          ids.includes(message.conversationId) ? ids : [...ids, message.conversationId],
        );
      }
    });
    // Staff: new work to handle (a request, a declaration...) shows as a pop-up too, without a stored notification.
    this.live.work.pipe(takeUntilDestroyed()).subscribe((work) => {
      const toast: LiveNotification = {
        id: work.id,
        type: 'REQUEST',
        title: work.label,
        body: null,
        targetType: work.kind,
        targetId: work.id,
        createdAt: new Date().toISOString(),
      };
      this.toasts.update((list) => [toast, ...list].slice(0, 3));
      setTimeout(() => this.closeToast(work.id), TOAST_MS);
    });
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.url.set(this.router.url);
        if (this.router.url.startsWith('/messages')) {
          this.unreadChats.set([]);
        }
        this.pageTitle.set(this.routeTitle(this.router.routerState.snapshot.root));
        this.loadUnread();
      });
  }

  /**
   * When a menu item is highlighted: the home ("/") only on the home itself, the others also on their sub-pages.
   * Query parameters are ignored (after sign-in the address carries "?iss=…").
   */
  protected activeOptions(link: string): IsActiveMatchOptions {
    return link === '/' ? HOME_ACTIVE : SECTION_ACTIVE;
  }

  protected toggleMenu(): void {
    const collapsed = !this.collapsed();
    this.collapsed.set(collapsed);
    try {
      localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0');
    } catch {
      // Private window or blocked storage: the menu just opens again on the next visit.
    }
  }

  /** Ctrl K (or Cmd K) opens the search from anywhere. */
  protected onKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.openSearch();
    }
  }

  protected openSearch(): void {
    const dialog = this.searchDialog()?.nativeElement;
    if (!dialog || dialog.open) {
      return;
    }
    this.query.set('');
    this.highlighted.set(0);
    dialog.showModal();
  }

  protected closeSearch(): void {
    this.searchDialog()?.nativeElement.close();
  }

  protected onQuery(value: string): void {
    this.query.set(value);
    this.highlighted.set(0);
  }

  /** Arrow keys move through the results, Enter opens the highlighted screen. */
  protected onSearchKey(event: KeyboardEvent): void {
    const count = this.results().length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.highlighted.set(count === 0 ? 0 : (this.highlighted() + step + count) % count);
    } else if (event.key === 'Enter') {
      const result = this.results()[this.highlighted()];
      if (result) {
        event.preventDefault();
        this.go(result.item.link);
      }
    }
  }

  protected go(link: string): void {
    this.closeSearch();
    void this.router.navigateByUrl(link);
  }

  /** Clicks on the dimmed area around the search box close it. */
  protected onDialogClick(event: MouseEvent): void {
    if (event.target === this.searchDialog()?.nativeElement) {
      this.closeSearch();
    }
  }

  /** The bell menu opened: load the latest notifications. */
  protected onNotificationsToggle(event: Event): void {
    if ((event as ToggleEvent).newState === 'open') {
      this.api.get<NotificationItem[]>('/me/notifications').subscribe({
        next: (list) => {
          this.notifications.set(list.slice(0, 8));
          this.unread.set(list.filter((n) => !n.readAt).length);
        },
        error: () => this.notifications.set([]),
      });
    }
  }

  /** Opens what a notification is about (its link), marking it read. */
  protected openNotification(item: NotificationItem): void {
    this.readNotification(item);
    if (item.link) {
      this.notificationsMenu()?.nativeElement.hidePopover();
      void this.router.navigateByUrl(item.link);
    }
  }

  /** A pop-up: its link, else the notifications page. */
  protected toastLink(toast: LiveNotification): string {
    return toast.link ?? '/notifications';
  }

  protected readNotification(item: NotificationItem): void {
    if (item.readAt) {
      return;
    }
    this.api.post(`/me/notifications/${item.id}/read`, {}).subscribe({
      next: () => {
        const now = new Date().toISOString();
        this.notifications.update((list) => list?.map((n) => (n.id === item.id ? { ...n, readAt: now } : n)) ?? null);
        this.unread.update((count) => Math.max(0, count - 1));
      },
      error: () => undefined,
    });
  }

  protected readAllNotifications(): void {
    this.api.post('/me/notifications/read-all', {}).subscribe({
      next: () => {
        const now = new Date().toISOString();
        this.notifications.update((list) => list?.map((n) => ({ ...n, readAt: n.readAt ?? now })) ?? null);
        this.unread.set(0);
      },
      error: () => undefined,
    });
  }

  /** The messages menu opened: load the latest discussions and what the establishment sent. */
  protected onMessagesToggle(event: Event): void {
    if ((event as ToggleEvent).newState === 'open') {
      this.api.get<Conversation[]>('/me/conversations').subscribe({
        next: (list) =>
          this.conversations.set(
            [...list].sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? '')).slice(0, 6),
          ),
        error: () => this.conversations.set([]),
      });
      this.loadInbox();
    }
  }

  protected openConversation(conversation: Conversation, menu: HTMLElement): void {
    menu.hidePopover();
    this.unreadChats.update((ids) => ids.filter((id) => id !== conversation.id));
    void this.router.navigate(['/messages'], { queryParams: { discussion: conversation.id } });
  }

  protected switchEstablishment(event: Event): void {
    void this.session.switchEstablishment((event.target as HTMLSelectElement).value);
  }

  protected closeToast(id: string): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }

  protected reload(): void {
    window.location.reload();
  }

  /** The title of the deepest active route (each route has a `title` in app.routes.ts). */
  private routeTitle(route: ActivatedRouteSnapshot): string {
    let title = route.title ?? '';
    let child = route.firstChild;
    while (child) {
      title = child.title ?? title;
      child = child.firstChild;
    }
    return title;
  }

  private loadInbox(): void {
    this.api.get<InboxItem[]>('/me/messages').subscribe({
      next: (list) => this.inbox.set(list),
      error: () => this.inbox.set([]),
    });
  }

  /** Refreshes the number on the bell; it is only a hint, so a failure just hides it. */
  private loadUnread(): void {
    if (this.session.status() !== 'ready') {
      return;
    }
    this.api.get<{ count: number }>('/me/notifications/unread-count').subscribe({
      next: (result) => this.unread.set(result.count),
      error: () => this.unread.set(0),
    });
  }
}
