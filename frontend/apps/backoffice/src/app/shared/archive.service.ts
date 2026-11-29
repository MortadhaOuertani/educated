import { Injectable, inject } from '@angular/core';
import { ApiService, SessionService, errorMessage } from '@edu/core';
import { ConfirmService } from '@edu/ui';
import { firstValueFrom } from 'rxjs';

/**
 * Deleting an object of the back office: asks for confirmation, then archives it (DELETE /api/archive/{type}/{id};
 * the object leaves the lists but stays readable where it is referenced).
 *   canDelete('Cycle') to show the button; await remove('Cycle', id, 'le cycle « Ingénieur »') → null when done,
 *   'cancelled' when the person said no, or the error message to show.
 */
@Injectable({ providedIn: 'root' })
export class ArchiveService {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly confirm = inject(ConfirmService);

  canDelete(type: string): boolean {
    return this.session.can(type, 'DELETE');
  }

  async remove(type: string, id: string, what: string): Promise<null | 'cancelled' | string> {
    const ok = await this.confirm.ask({
      title: 'Supprimer',
      message: `Supprimer ${what} ? Il disparaît des listes ; ce qui y fait référence reste consultable.`,
      confirmLabel: 'Supprimer',
      danger: true,
    });
    if (!ok) {
      return 'cancelled';
    }
    try {
      await firstValueFrom(this.api.delete(`/archive/${type}/${id}`));
      return null;
    } catch (e) {
      return errorMessage(e);
    }
  }
}
