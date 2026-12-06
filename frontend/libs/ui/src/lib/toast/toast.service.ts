import { Injectable, WritableSignal, inject, signal } from '@angular/core';

/** How long a pop-up stays when nobody closes it. */
export const TOAST_MS = 10_000;

export type ToastTone = 'success' | 'error';

export interface PageToast {
  id: number;
  text: string;
  tone: ToastTone;
}

/** Page messages (« Étudiant enregistré », an error...) shown by the shell at the top right, like notifications. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly items = signal<PageToast[]>([]);
  private next = 0;

  show(text: string, tone: ToastTone = 'success'): void {
    const id = ++this.next;
    // The same text again replaces the old one (a repeated click must not stack copies).
    this.items.update((list) => [{ id, text, tone }, ...list.filter((t) => t.text !== text)].slice(0, 4));
    setTimeout(() => this.close(id), TOAST_MS);
  }

  close(id: number): void {
    this.items.update((list) => list.filter((t) => t.id !== id));
  }
}

/**
 * A page's message signal whose messages go to the top-right pop-ups instead of the page: `set(text)` shows one,
 * `set(null)` does nothing (the pop-up closes by itself). Reading it always gives null, so the page draws no banner.
 */
export function toastSignal(tone: ToastTone): WritableSignal<string | null> {
  const toasts = inject(ToastService);
  const message = signal<string | null>(null);
  message.set = (text: string | null) => {
    if (text) {
      toasts.show(text, tone);
    }
  };
  message.update = (change: (value: string | null) => string | null) => message.set(change(null));
  return message;
}
