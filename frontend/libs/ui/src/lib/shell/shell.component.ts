import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ActivatedRouteSnapshot,
  IsActiveMatchOptions,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import { ApiService, SessionService } from '@edu/core';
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

  protected readonly menuOpen = signal(false);
  protected readonly pageTitle = signal('');
  protected readonly unread = signal(0);
  protected readonly bottomItems = computed(() => bottomBarItems(this.navItems()));
  protected readonly initials = computed(() => initialsOf(this.session.displayName()));

  constructor() {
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
