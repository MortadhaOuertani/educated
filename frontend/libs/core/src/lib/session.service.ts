import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { OAuthService } from 'angular-oauth2-oidc';
import { firstValueFrom } from 'rxjs';
import { UNITEK_CONFIG } from './config';
import { EstablishmentStore } from './establishment-store';
import { AppModule, Establishment, Me, Operation } from './models';
import { PORTAL_LABEL, portalsOf } from './portals';
import { errorMessage } from './problem';

/** Added to the address when one portal sends a person to another (see start()). */
export const PORTAL_SWITCH_PARAM = 'portal-switch';
/** Set while the app signs in again after the API refused a kept token, so it does so only once in a row. */
const RESIGN_IN_KEY = 'edu.resign-in';

export type SessionStatus = 'loading' | 'ready' | 'redirecting' | 'error' | 'blocked' | 'public';

/** Signs the user in with Keycloak and keeps their profile and rights (from /api/me). */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly oauth = inject(OAuthService);
  private readonly http = inject(HttpClient);
  private readonly config = inject(UNITEK_CONFIG);
  private readonly establishmentStore = inject(EstablishmentStore);

  readonly status = signal<SessionStatus>('loading');
  readonly error = signal<string | null>(null);
  /** Why the staff suspended this account (status 'blocked'); empty when they gave none. */
  readonly blockedReason = signal('');
  readonly me = signal<Me | null>(null);
  readonly establishments = signal<Establishment[]>([]);
  readonly selectedEstablishmentId = this.establishmentStore.selected;

  /**
   * The other portals this person may open, for example the back office for a teacher who was given a back-office
   * role by the Super Admin. Each link drops the other portal's old token on arrival (see start()).
   */
  readonly otherPortals = computed(() => {
    const me = this.me();
    if (!me) {
      return [];
    }
    return portalsOf(me)
      .filter((portal) => portal !== this.config.portal)
      .map((portal) => ({
        portal,
        label: PORTAL_LABEL[portal],
        url: `${this.config.portalUrls[portal]}/?${PORTAL_SWITCH_PARAM}=1`,
      }));
  });

  /** The establishment worked in, with its logo. */
  readonly establishment = computed(
    () =>
      this.establishments().find((e) => e.id === this.selectedEstablishmentId()) ?? this.establishments()[0] ?? null,
  );

  readonly displayName = computed(() => {
    const me = this.me();
    if (!me) {
      return '';
    }
    const name = [me.firstName, me.lastName].filter(Boolean).join(' ');
    return name || me.username;
  });

  /** Called once when the app starts. Redirects to Keycloak if the user is not signed in yet. */
  async start(): Promise<void> {
    const path = window.location.pathname;
    if ((this.config.publicPaths ?? []).some((p) => path === p || path.startsWith(p + '/'))) {
      this.status.set('public');
      return;
    }
    this.oauth.configure({
      issuer: this.config.issuer,
      clientId: this.config.clientId,
      redirectUri: window.location.origin + '/',
      postLogoutRedirectUri: window.location.origin + '/',
      responseType: 'code',
      scope: 'openid profile email',
      requireHttps: 'remoteOnly',
    });
    this.forgetTokenAfterPortalSwitch();
    const refusal = this.takeSignInError();
    // A sign-in page left open too long: a new one simply opens. Anything else is shown, « Réessayer » asks again.
    if (refusal && refusal !== 'authentication_expired') {
      this.fail(`Connexion refusée par le serveur d’authentification (${refusal}).`);
      return;
    }
    try {
      await this.oauth.loadDiscoveryDocumentAndLogin();
    } catch {
      this.fail('Connexion impossible au serveur d’authentification (Keycloak).');
      return;
    }
    if (!this.oauth.hasValidAccessToken()) {
      return; // the browser is on its way to the Keycloak sign-in page
    }
    this.oauth.setupAutomaticSilentRefresh();
    try {
      await this.loadProfile();
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 403 && error.error?.code === 'account.blocked') {
        this.blockedReason.set(error.error?.reason ?? '');
        this.status.set('blocked');
        return;
      }
      // A token kept by the browser that the API no longer accepts: sign in again, once (no loop if it fails anew).
      if (error instanceof HttpErrorResponse && error.status === 401 && !sessionStorage.getItem(RESIGN_IN_KEY)) {
        sessionStorage.setItem(RESIGN_IN_KEY, '1');
        this.status.set('redirecting');
        this.oauth.logOut(true);
        this.oauth.initCodeFlow();
        return;
      }
      this.fail(errorMessage(error));
      return;
    }
    sessionStorage.removeItem(RESIGN_IN_KEY);
    const me = this.me();
    const portals = me ? portalsOf(me) : [];
    if (portals.length > 0 && !portals.includes(this.config.portal)) {
      // This portal is not for this person (for example a teacher on the student portal): open theirs.
      this.status.set('redirecting');
      this.goTo(`${this.config.portalUrls[portals[0]]}/?${PORTAL_SWITCH_PARAM}=1`);
      return;
    }
    this.status.set('ready');
  }

  /**
   * Each portal runs on its own address and keeps its own copy of the sign-in token. When another portal
   * sends the person here, a token kept from an earlier visit may belong to someone else (who signed out
   * elsewhere), so it is dropped and Keycloak tells us who is signed in now.
   */
  private forgetTokenAfterPortalSwitch(): void {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(PORTAL_SWITCH_PARAM)) {
      return;
    }
    this.oauth.logOut(true);
    url.searchParams.delete(PORTAL_SWITCH_PARAM);
    window.history.replaceState(null, '', url.toString());
  }

  /** The error Keycloak sent back in the address, taken out of it: kept there, every reload would fail again. */
  private takeSignInError(): string | null {
    const url = new URL(window.location.href);
    const error = url.searchParams.get('error_description') ?? url.searchParams.get('error');
    if (!url.searchParams.has('error')) {
      return null;
    }
    ['error', 'error_description', 'state', 'session_state', 'iss'].forEach((p) => url.searchParams.delete(p));
    window.history.replaceState(null, '', url.toString());
    return error;
  }

  /** Leaves the app for another portal. A separate method so tests can replace it. */
  goTo(url: string): void {
    window.location.assign(url);
  }

  private fail(message: string): void {
    this.error.set(message);
    this.status.set('error');
  }

  /** Loads /api/me and the establishments the user may switch to. */
  async loadProfile(): Promise<void> {
    let me: Me;
    try {
      me = await firstValueFrom(this.http.get<Me>(`${this.config.apiUrl}/me`));
    } catch (error) {
      // A remembered establishment the user no longer has access to: forget it and try again.
      if (error instanceof HttpErrorResponse && error.status === 403 && this.establishmentStore.selected()) {
        this.establishmentStore.select(null);
        me = await firstValueFrom(this.http.get<Me>(`${this.config.apiUrl}/me`));
      } else {
        throw error;
      }
    }
    this.me.set(me);
    const list = await firstValueFrom(
      this.http.get<Establishment[]>(`${this.config.apiUrl}/parametrage/establishments`),
    );
    this.establishments.set(list);
    if (!this.establishmentStore.selected() && me.establishmentId) {
      this.establishmentStore.select(me.establishmentId);
    }
  }

  async switchEstablishment(id: string): Promise<void> {
    this.establishmentStore.select(id);
    await this.loadProfile();
  }

  /** The name or the logo changed: every place that shows them follows. */
  setEstablishment(changed: Establishment): void {
    this.establishments.update((list) => list.map((e) => (e.id === changed.id ? changed : e)));
  }

  /** Mirrors the backend rule: administrative users may do everything. The backend still checks every call. */
  can(entityType: string, operation: Operation): boolean {
    const me = this.me();
    return !!me && (me.administrative || (me.permissions[entityType] ?? []).includes(operation));
  }

  /** False when one of the user's roles denies this action (for example 'Payer'); administrative users run all. */
  canRunAction(action: string): boolean {
    const me = this.me();
    return !!me && (me.administrative || !me.deniedActions.includes(action));
  }

  /** False when the user's roles hide this menu section (its link, e.g. '/mentions'). */
  isSectionVisible(link: string): boolean {
    const me = this.me();
    return !!me && (me.administrative || !me.hiddenSections.includes(link));
  }

  isModuleVisible(module: AppModule): boolean {
    const me = this.me();
    return !!me && (me.administrative || me.visibleModules.includes(module));
  }

  logout(): void {
    this.establishmentStore.select(null);
    this.oauth.logOut();
  }
}
