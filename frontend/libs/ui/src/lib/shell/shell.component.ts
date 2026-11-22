import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ActivatedRouteSnapshot,
  IsActiveMatchOptions,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import { ApiService, LiveNotification, LiveService, SessionService } from '@edu/core';
import { filter } from 'rxjs';
import { IconComponent } from '../icon/icon.component';
import { ThemeService } from '../theme/theme.service';
import { NavItem, bottomBarItems, initialsOf } from './shell.model';

const HOME_ACTIVE: IsActiveMatchOptions = {
  paths: 'exact',
  queryParams: 'ignored',
  fragment: 'ignored',
  matrixParams: 'ignored',
};
/** How long a notification pop-up stays on screen. */
const TOAST_MS = 6000;
const SECTION_ACTIVE: IsActiveMatchOptions = { ...HOME_ACTIVE, paths: 'subset' };

/**
 * Page frame shared by the three portals: the side menu (blue brand block, then the sections), a top bar with the
 * page name, the notifications bell and the person, and on phones a bottom bar with the main sections.
 */
@Component({
  selector: 'edu-shell',
  imports: [RouterLink, RouterLinkActive, IconComponent],
  templateUrl: './shell.component.html',
})
export class ShellComponent {
  readonly title = input.required<string>();
  readonly navItems = input<NavItem[]>([]);

  protected readonly session = inject(SessionService);
  protected readonly theme = inject(ThemeService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly live = inject(LiveService);

  protected readonly menuOpen = signal(false);
  protected readonly pageTitle = signal('');
  protected readonly unread = signal(0);
  /** Pop-ups of the notifications that just arrived (at most three, each shown for a few seconds). */
  protected readonly toasts = signal<LiveNotification[]>([]);
  protected readonly bottomItems = computed(() => bottomBarItems(this.navItems()));
  protected readonly initials = computed(() => initialsOf(this.session.displayName()));

  /** The theme last saved on the account (LIGHT, DARK or SYSTEM); null until the person is signed in. */
  private savedTheme: string | null = null;

  constructor() {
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
      }
    });
    this.live.notifications.pipe(takeUntilDestroyed()).subscribe((notification) => {
      this.unread.update((count) => count + 1);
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
