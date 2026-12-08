import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, SessionService, errorMessage } from '@edu/core';
import {
  EmptyStateComponent,
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  ModalComponent,
  Picker,
  RowAction,
  RowActionsComponent,
  StructuralProject,
  applyFilters,
  toastSignal,
} from '@edu/ui';
import { LineRowComponent } from '../../shared/line-row.component';
import { RecordActions } from '../../shared/record-actions.service';

const PATH = '/reunions/projects';

/** Projets structurants: a meeting, a decision or an action can belong to one; it has a person in charge. */
@Component({
  selector: 'edu-projects-page',
  imports: [FormsModule, EmptyStateComponent, FilterBarComponent, IconComponent, ModalComponent, RowActionsComponent, LineRowComponent],
  templateUrl: './projects.page.html',
})
export class ProjectsPage {
  protected readonly session = inject(SessionService);
  protected readonly act = inject(RecordActions);
  private readonly api = inject(ApiService);

  protected readonly projects = signal<StructuralProject[]>([]);
  /** The staff who can be in charge (persons of the « Personnel » tab of the participant picker). */
  protected readonly staff = signal<{ userId: string; name: string }[]>([]);
  protected readonly filters = signal<FilterValues>({});
  protected readonly fields: FilterField[] = [
    { key: 'code', label: 'Code' },
    { key: 'name', label: 'Nom' },
    { key: 'ownerName', label: 'Responsable' },
  ];
  protected readonly shown = computed(() => applyFilters(this.projects(), this.fields, this.filters()));
  protected readonly open = signal(false);
  protected readonly editId = signal<string | null>(null);
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');
  protected form = { code: '', name: '', description: '', ownerUserId: '', active: true };

  constructor() {
    this.load();
    this.api.get<Picker>('/me/recipients', { mode: 'meeting' }).subscribe((p) => {
      const people = (p.tabs.find((t) => t.id === 'staff')?.sections ?? [])
        .flatMap((s) => s.items)
        .filter((o) => o.person && o.key.startsWith('staff:'))
        .map((o) => ({ userId: o.key.slice('staff:'.length), name: o.label }));
      const unique = new Map(people.map((x) => [x.userId, x]));
      this.staff.set([...unique.values()].sort((a, b) => a.name.localeCompare(b.name)));
    });
  }

  protected edit(p?: StructuralProject): void {
    this.form = p
      ? { code: p.code, name: p.name, description: p.description ?? '', ownerUserId: p.ownerUserId ?? '', active: p.active }
      : { code: '', name: '', description: '', ownerUserId: '', active: true };
    this.editId.set(p?.id ?? null);
    this.open.set(true);
  }

  protected save(): void {
    const id = this.editId();
    const body = { ...this.form, description: this.form.description || null, ownerUserId: this.form.ownerUserId || null };
    (id ? this.api.put(`${PATH}/${id}`, body) : this.api.post(PATH, body)).subscribe({
      next: () => {
        this.open.set(false);
        this.notice.set(id ? 'Projet modifié.' : 'Projet ajouté.');
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private load(): void {
    this.api.get<StructuralProject[]>(PATH).subscribe({
      next: (list) => this.projects.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected actions(p: StructuralProject): (RowAction | null)[] {
    const ref = { type: 'StructuralProject', id: p.id, what: `le projet « ${p.code} »` };
    const done = () => this.load();
    return [this.act.edit(ref, () => this.edit(p)), this.act.activation(ref, p.active, done), this.act.remove(ref, done)];
  }
}
