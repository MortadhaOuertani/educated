import { Injectable, inject, signal } from '@angular/core';
import { ApiService, SessionService, errorMessage } from '@edu/core';
import { ActionName, ConfirmService, RowAction } from '@edu/ui';
import { Observable, firstValueFrom } from 'rxjs';

/** The record an action is about: its permission type, id, and how a sentence names it ("la salle « A1 »"). */
export interface RecordRef {
  type: string;
  id: string;
  what: string;
}

/**
 * Builds the actions of a row for <edu-row-actions>: only those the role may do, asking to confirm what hides or
 * removes something, then telling the result in a pop-up message (drawn by the app) and calling `done` to reload.
 *
 *   const ref = { type: 'Room', id: r.id, what: `la salle « ${r.code} »` };
 *   [actions.edit(ref, () => openRoom(r)), ...actions.activation(ref, r.active, load), actions.remove(ref, load)]
 */
@Injectable({ providedIn: 'root' })
export class RecordActions {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly confirm = inject(ConfirmService);

  /** The last result, shown for a few seconds. */
  readonly message = signal<{ text: string; error: boolean } | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;

  edit(ref: RecordRef, run: () => void, off: string | null = null): RowAction | null {
    return this.session.can(ref.type, 'WRITE') ? { kind: 'edit', run, off } : null;
  }

  remove(ref: RecordRef, done: () => void, off: string | null = null, path?: string): RowAction | null {
    if (!this.session.can(ref.type, 'DELETE')) {
      return null;
    }
    const run = () =>
      void this.ask(
        {
          title: 'Supprimer',
          message: `Supprimer ${ref.what} ? Il ne sera plus dans les listes ; ce qui y fait référence reste consultable.`,
          confirmLabel: 'Supprimer',
        },
        () => this.api.delete(path ?? `/archive/${ref.type}/${ref.id}`),
        `Supprimé : ${ref.what}.`,
        done,
      );
    return { kind: 'delete', run, off };
  }

  /** « Désactiver » or « Activer », whichever applies. */
  activation(ref: RecordRef, active: boolean, done: () => void): RowAction | null {
    return active
      ? this.state(ref, 'deactivate', 'DEACTIVATE', done, {
          confirm: `Désactiver ${ref.what} ? Il ne sera plus proposé dans les formulaires.`,
        })
      : this.state(ref, 'activate', 'ACTIVATE', done);
  }

  /** A state change of the server (PUT /api/states): unpublish, close, reopen… */
  state(
    ref: RecordRef,
    kind: ActionName,
    action: string,
    done: () => void,
    options: { label?: string; confirm?: string; off?: string | null } = {},
  ): RowAction | null {
    return this.call(ref, kind, () => this.api.put(`/states/${ref.type}/${ref.id}`, { action }), done, options);
  }

  /** Any other request on the record (publish, pay…), with the role's WRITE right on its type. */
  call(
    ref: RecordRef,
    kind: ActionName,
    request: () => Observable<unknown>,
    done: () => void,
    options: { label?: string; confirm?: string; off?: string | null } = {},
  ): RowAction | null {
    if (!this.session.can(ref.type, 'WRITE')) {
      return null;
    }
    const run = () =>
      void this.ask(
        options.confirm
          ? { title: 'Confirmer', message: options.confirm, confirmLabel: options.label ?? 'Confirmer' }
          : null,
        request,
        'Enregistré.',
        done,
      );
    return { kind, run, label: options.label, off: options.off };
  }

  say(text: string, error = false): void {
    clearTimeout(this.timer);
    this.message.set({ text, error });
    this.timer = setTimeout(() => this.message.set(null), error ? 8000 : 4000);
  }

  private async ask(
    question: { title: string; message: string; confirmLabel: string } | null,
    request: () => Observable<unknown>,
    success: string,
    done: () => void,
  ): Promise<void> {
    if (question && !(await this.confirm.ask({ ...question, danger: true }))) {
      return;
    }
    try {
      await firstValueFrom(request(), { defaultValue: null });
      this.say(success);
      done();
    } catch (e) {
      this.say(errorMessage(e), true);
    }
  }
}
