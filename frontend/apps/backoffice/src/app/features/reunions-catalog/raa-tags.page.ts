import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, SessionService, errorMessage } from '@edu/core';
import {
  EmptyStateComponent,
  IconComponent,
  ModalComponent,
  RaaTag,
  RowAction,
  RowActionsComponent,
  toastSignal,
} from '@edu/ui';
import { LineRowComponent } from '../../shared/line-row.component';
import { RecordActions } from '../../shared/record-actions.service';

const PATH = '/reunions/tags';

/**
 * Étiquettes RAA: a point of a compte rendu, a decision or an action carrying one of them goes into the Rapport
 * Annuel d'Activité (export RAA of the meetings list).
 */
@Component({
  selector: 'edu-raa-tags-page',
  imports: [FormsModule, EmptyStateComponent, IconComponent, ModalComponent, RowActionsComponent, LineRowComponent],
  templateUrl: './raa-tags.page.html',
})
export class RaaTagsPage {
  protected readonly session = inject(SessionService);
  protected readonly act = inject(RecordActions);
  private readonly api = inject(ApiService);

  protected readonly tags = signal<RaaTag[]>([]);
  protected readonly open = signal(false);
  protected readonly editId = signal<string | null>(null);
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');
  protected form = { label: '', description: '', active: true };

  constructor() {
    this.load();
  }

  protected edit(t?: RaaTag): void {
    this.form = t ? { label: t.label, description: t.description ?? '', active: t.active } : { label: '', description: '', active: true };
    this.editId.set(t?.id ?? null);
    this.open.set(true);
  }

  protected save(): void {
    const id = this.editId();
    const body = { ...this.form, description: this.form.description || null };
    (id ? this.api.put(`${PATH}/${id}`, body) : this.api.post(PATH, body)).subscribe({
      next: () => {
        this.open.set(false);
        this.notice.set(id ? 'Étiquette modifiée.' : 'Étiquette ajoutée.');
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private load(): void {
    this.api.get<RaaTag[]>(PATH).subscribe({
      next: (list) => this.tags.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected actions(t: RaaTag): (RowAction | null)[] {
    const ref = { type: 'RaaTag', id: t.id, what: `l'étiquette « ${t.label} »` };
    const done = () => this.load();
    return [this.act.edit(ref, () => this.edit(t)), this.act.activation(ref, t.active, done), this.act.remove(ref, done)];
  }
}
