import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { SessionService } from './session.service';

/** The staff blocked this account while it was open: every page gives way to « Votre accès est suspendu ». */
export const blockedInterceptor: HttpInterceptorFn = (request, next) => {
  const session = inject(SessionService);
  return next(request).pipe(
    tap({
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 403 && error.error?.code === 'account.blocked') {
          session.blockedReason.set(error.error?.reason ?? '');
          session.status.set('blocked');
        }
      },
    }),
  );
};
