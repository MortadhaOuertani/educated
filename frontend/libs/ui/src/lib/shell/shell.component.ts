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
import { TOAST_MS, ToastService } from '../toast/toast.service';
import { MailItem } from '../mail/mail.model';
import { NotificationItem, notificationLink, portalPages } from '../notifications/notifications.model';
import { NavGroup, NavItem, bottomBarItems, groupOfUrl, initialsOf, timeAgo } from './shell.model';

const HOME_ACTIVE: IsActiveMatchOptions = {
  paths: 'exact',
  queryParams: 'ignored',
  fragment: 'ignored',
  matrixParams: 'ignored',
};
/** How long a notification pop-up stays on screen. */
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

/** The menu as the person left it; never chosen yet, closed on a tablet-sized screen so the page has the room. */
function readCollapsed(): boolean {
  try {
    const saved = localStorage.getItem(COLLAPSED_KEY);
    if (saved !== null) {
      return saved === '1';
    }
    return typeof matchMedia === 'function' && matchMedia('(max-width: 1100px)').matches;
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
  /** The person's photo, shown instead of the initials. */
  readonly avatarUrl = input<string | null>(null);
  /** Where the person in the top bar leads (their profile), if the portal has one. */
  readonly profileLink = input<string | null>(null);
  /** 'top': the sections as a bar across the top and the screens of the open section under it, no side menu. */
  readonly layout = input<'side' | 'top'>('side');
  protected readonly top = computed(() => this.layout() === 'top' && this.navGroups().length > 0);
  protected readonly session = inject(SessionService);
  protected readonly theme = inject(ThemeService);
  protected readonly establishment = computed(() => {
    const list = this.session.establishments();
    return list.find((e) => e.id === this.session.selectedEstablishmentId()) ?? list[0] ?? null;
  });
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  /** This portal's pages, to send a notification without a link of its own to the right one. */
  private readonly pages = portalPages(this.router.config);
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
  /** The section the page belongs to, or null for a page outside the menu (the profile). */
  protected readonly activeGroup = computed(() => groupOfUrl(this.navGroups(), this.url()));

  /** The side menu's own search: only the screens (or modules) whose name matches stay, their modules open. */
  protected readonly navQuery = signal('');
  protected readonly shownGroups = computed(() => {
    const words = plain(this.navQuery()).split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      return this.navGroups();
    }
    return this.navGroups()
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => words.every((w) => plain(item.label + ' ' + group.label).includes(w))),
      }))
      .filter((group) => group.items.length > 0);
  });
  protected readonly shownItems = computed(() => {
    const words = plain(this.navQuery()).split(/\s+/).filter(Boolean);
    return this.navItems().filter((item) => words.every((w) => plain(item.label).includes(w)));
  });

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
  /** The messages received (messagerie); null until loaded. */
  protected readonly mails = signal<MailItem[] | null>(null);
  protected readonly unreadMessages = computed(() => (this.mails() ?? []).filter((m) => m.unread).length);
  /** The latest received messages for the menu, unread ones first. */
  protected readonly latestMails = computed(() =>
    [...(this.mails() ?? [])].sort((a, b) => Number(b.unread) - Number(a.unread)).slice(0, 6),
  );
  /** Pop-ups of the notifications that just arrived (at most three, each shown for a few seconds). */
  protected readonly toasts = signal<LiveNotification[]>([]);
  /** Page messages (saved, sent, refused...), shown above the notifications. */
  protected readonly pageToasts = inject(ToastService);
  protected readonly bottomItems = computed(() => bottomBarItems(this.allItems()));
  protected readonly enabledItems = computed(() => this.allItems().filter((item) => !item.disabled));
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
        untracked(() => this.loadMails());
      }
    });
    this.live.notifications.pipe(takeUntilDestroyed()).subscribe((notification) => {
      this.unread.update((count) => count + 1);
      if (notification.type === 'MESSAGE') {
        this.loadMails();
      }
      this.toasts.update((list) => [notification, ...list].slice(0, 3));
      setTimeout(() => this.closeToast(notification.id), TOAST_MS);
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
        if (this.session.status() === 'ready') {
          this.loadMails();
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

  /** A section menu of the top bar opened: it shows under its button, kept inside the window. */
  protected placeMenu(event: Event, trigger: HTMLElement, menu: HTMLElement): void {
    if ((event as ToggleEvent).newState !== 'open') {
      return;
    }
    const box = trigger.getBoundingClientRect();
    const left = Math.max(8, Math.min(box.left, window.innerWidth - menu.offsetWidth - 8));
    menu.style.top = `${box.bottom + 6}px`;
    menu.style.left = `${left}px`;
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
    const link = notificationLink(item, this.pages);
    if (link) {
      this.notificationsMenu()?.nativeElement.hidePopover();
      void this.router.navigateByUrl(link);
    }
  }

  /** A pop-up: its link, else the notifications page. */
  protected toastLink(toast: LiveNotification): string {
    return notificationLink(toast, this.pages) ?? '/notifications';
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

  /** The messages menu opened: load the latest received messages. */
  protected onMessagesToggle(event: Event): void {
    if ((event as ToggleEvent).newState === 'open') {
      this.loadMails();
    }
  }

  protected openMail(mail: MailItem, menu: HTMLElement): void {
    menu.hidePopover();
    void this.router.navigate(['/messages'], { queryParams: { open: mail.id } });
  }

  protected switchEstablishment(event: Event): void {
    void this.session.switchEstablishment((event.target as HTMLSelectElement).value);
  }

  /** Opens what a pop-up is about (its link may carry a query, "/messages?open=…"). */
  protected openToast(event: Event, toast: LiveNotification): void {
    event.preventDefault();
    this.closeToast(toast.id);
    void this.router.navigateByUrl(this.toastLink(toast));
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

  private loadMails(): void {
    this.api.get<MailItem[]>('/me/mail', { box: 'in' }).subscribe({
      next: (list) => this.mails.set(list),
      error: () => this.mails.set([]),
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
