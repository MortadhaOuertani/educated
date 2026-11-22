import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideEducated } from '@edu/core';
import { appRoutes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(appRoutes),
    provideEducated({
      issuer: 'http://localhost:8081/realms/educated',
      clientId: 'educated-web',
      apiUrl: '/api',
      portal: 'STUDENT',
      portalUrls: {
        STUDENT: 'http://localhost:4200',
        TEACHER: 'http://localhost:4201',
        BACK_OFFICE: 'http://localhost:4202',
      },
    }),
  ],
};
