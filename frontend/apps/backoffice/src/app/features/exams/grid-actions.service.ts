import { Injectable, inject } from '@angular/core';
import { ApiService, SessionService } from '@edu/core';
import { RowAction } from '@edu/ui';
import { RecordActions } from '../../shared/record-actions.service';
import { Grid } from './exams.model';

/** The actions of an assessment, the same in Évaluations and in Grilles de notes. */
@Injectable({ providedIn: 'root' })
export class GridActions {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly act = inject(RecordActions);

  of(
    g: { id: string; status: Grid['status'] },
    what: string,
    enter: () => void,
    done: () => void,
  ): (RowAction | null)[] {
    const ref = { type: 'GradeGrid', id: g.id, what };
    const post = (action: string) => () => this.api.post(`/examens/grade-grids/${g.id}/${action}`, {});
    const entering = g.status === 'OPEN' || g.status === 'IN_PROGRESS';
    return [
      {
        kind: entering && this.session.can('GradeEntry', 'WRITE') ? 'edit' : 'view',
        label: entering ? 'Saisir les notes' : 'Voir les notes',
        run: enter,
      },
      entering
        ? this.act.call({ ...ref, type: 'GradeEntry' }, 'approve', post('confirm'), done, { label: 'Confirmer' })
        : this.act.state(ref, 'open', 'REOPEN', done, {
            label: 'Rouvrir la saisie',
            off: g.status === 'PUBLISHED' ? 'dépubliez d’abord' : null,
          }),
      g.status === 'PUBLISHED'
        ? this.act.state(ref, 'unpublish', 'UNPUBLISH', done, {
            confirm: `Dépublier ${what} ? Les étudiants ne verront plus ces notes.`,
          })
        : this.act.call(ref, 'publish', post('publish'), done, {
            off: g.status === 'CONFIRMED' ? null : 'confirmez d’abord les notes',
          }),
      this.act.remove(ref, done, entering ? null : 'notes confirmées', `/examens/grade-grids/${g.id}`),
    ];
  }
}
