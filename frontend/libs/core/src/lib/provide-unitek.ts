import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { provideHttpClient, withInterceptors, withInterceptorsFromDi } from '@angular/common/http';
import {
  EnvironmentProviders,
  LOCALE_ID,
  inject,
  makeEnvironmentProviders,
  provideAppInitializer,
} from '@angular/core';
import { provideOAuthClient } from 'angular-oauth2-oidc';
import { UNITEK_CONFIG, UnitekConfig } from './config';
import { blockedInterceptor } from './blocked.interceptor';
import { establishmentInterceptor } from './establishment.interceptor';
import { SessionService } from './session.service';

/**
 * Everything an Unitek portal needs: HTTP with the Keycloak token and the establishment header,
 * French dates and numbers (the interface is in French), and sign-in before the first screen is shown.
 */
export function provideUnitek(config: UnitekConfig): EnvironmentProviders {
  registerLocaleData(localeFr);
  return makeEnvironmentProviders([
    { provide: UNITEK_CONFIG, useValue: config },
    { provide: LOCALE_ID, useValue: 'fr' },
    provideHttpClient(withInterceptorsFromDi(), withInterceptors([establishmentInterceptor, blockedInterceptor])),
    provideOAuthClient({
      resourceServer: { allowedUrls: [config.apiUrl], sendAccessToken: true },
    }),
    provideAppInitializer(() => inject(SessionService).start()),
  ]);
}
