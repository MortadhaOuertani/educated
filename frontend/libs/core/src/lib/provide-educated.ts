import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { provideHttpClient, withInterceptors, withInterceptorsFromDi } from '@angular/common/http';
import { EnvironmentProviders, LOCALE_ID, inject, makeEnvironmentProviders, provideAppInitializer } from '@angular/core';
import { provideOAuthClient } from 'angular-oauth2-oidc';
import { EDUCATED_CONFIG, EducatedConfig } from './config';
import { establishmentInterceptor } from './establishment.interceptor';
import { SessionService } from './session.service';

/**
 * Everything an Educated portal needs: HTTP with the Keycloak token and the establishment header,
 * French dates and numbers (the interface is in French), and sign-in before the first screen is shown.
 */
export function provideEducated(config: EducatedConfig): EnvironmentProviders {
  registerLocaleData(localeFr);
  return makeEnvironmentProviders([
    { provide: EDUCATED_CONFIG, useValue: config },
    { provide: LOCALE_ID, useValue: 'fr' },
    provideHttpClient(withInterceptorsFromDi(), withInterceptors([establishmentInterceptor])),
    provideOAuthClient({
      resourceServer: { allowedUrls: [config.apiUrl], sendAccessToken: true },
    }),
    provideAppInitializer(() => inject(SessionService).start()),
  ]);
}
