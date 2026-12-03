import { InjectionToken } from '@angular/core';

export type Portal = 'STUDENT' | 'TEACHER' | 'BACK_OFFICE';

/** Where the app finds Keycloak and the backend. */
export interface UnitekConfig {
  /** Keycloak realm URL, e.g. http://localhost:8081/realms/unitek */
  issuer: string;
  /** Public Keycloak client used by the web portals. */
  clientId: string;
  /** Base path of the backend API (proxied to the backend in development). */
  apiUrl: string;
  portal: Portal;
  /** Address of each portal, used to send a person to the portal that fits them. */
  portalUrls: Record<Portal, string>;
  /** Pages open without signing in (the pre-registration form): the app starts on them without Keycloak. */
  publicPaths?: string[];
}

export const UNITEK_CONFIG = new InjectionToken<UnitekConfig>('UNITEK_CONFIG');
