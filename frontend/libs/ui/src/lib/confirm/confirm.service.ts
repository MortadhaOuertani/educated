import { Injectable, signal } from '@angular/core';

/** What a confirmation asks. */
export interface ConfirmRequest {
  title: string;
  message: string;
  /** The confirm button's label, a verb ("Supprimer"). */
  confirmLabel: string;
  /** Red confirm button (deleting, cancelling). */
  danger?: boolean;
}

/**
 * Asks the person to confirm an action in a small pop-up (drawn once by the shell, <edu-confirm-host>):
 *   if (await confirm.ask({ title: 'Supprimer la classe', message: '…', confirmLabel: 'Supprimer', danger: true })) …
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly request = signal<ConfirmRequest | null>(null);
  private resolve: ((ok: boolean) => void) | null = null;

  ask(request: ConfirmRequest): Promise<boolean> {
    this.resolve?.(false);
    this.request.set(request);
    return new Promise((resolve) => (this.resolve = resolve));
  }

  answer(ok: boolean): void {
    this.resolve?.(ok);
    this.resolve = null;
    this.request.set(null);
  }
}
