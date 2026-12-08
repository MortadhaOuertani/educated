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
  RowAction,
  RowActionsComponent,
  applyFilters,
  toastSignal,
} from '@edu/ui';
import { LineRowComponent } from '../../shared/line-row.component';
import { RecordActions } from '../../shared/record-actions.service';

interface Department {
  id: string;
  recordNumber: number;
  code: string;
  name: string;
}

const PATH = '/parametrage/departments';

/**
 * Départements: a code and a name. Each teacher belongs to one (fiche enseignant), so a meeting can invite « les
 * enseignants du département »; meetings are also classed and archived by département.
 */
@Component({
  selector: 'edu-departments-page',
  imports: [FormsModule, EmptyStateComponent, FilterBarComponent, IconComponent, ModalComponent, RowActionsComponent, LineRowComponent],
  templateUrl: './departments.page.html',
})
export class DepartmentsPage {
  protected readonly session = inject(SessionService);
  protected readonly act = inject(RecordActions);
  private readonly api = inject(ApiService);

  protected readonly departments = signal<Department[]>([]);
  protected readonly filters = signal<FilterValues>({});
  protected readonly fields: FilterField[] = [
    { key: 'code', label: 'Code' },
    { key: 'name', label: 'Nom' },
  ];
  protected readonly shown = computed(() => applyFilters(this.departments(), this.fields, this.filters()));
  protected readonly open = signal(false);
  protected readonly editId = signal<string | null>(null);
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');
  protected form = { code: '', name: '' };

  constructor() {
    this.load();
  }

  protected edit(d?: Department): void {
    this.form = d ? { code: d.code, name: d.name } : { code: '', name: '' };
    this.editId.set(d?.id ?? null);
    this.open.set(true);
  }

  protected save(): void {
    const id = this.editId();
    (id ? this.api.put(`${PATH}/${id}`, this.form) : this.api.post(PATH, this.form)).subscribe({
      next: () => {
        this.open.set(false);
        this.notice.set(id ? 'Département modifié.' : 'Département ajouté.');
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private load(): void {
    this.api.get<Department[]>(PATH).subscribe({
      next: (list) => this.departments.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected actions(d: Department): (RowAction | null)[] {
    const ref = { type: 'Department', id: d.id, what: `le département « ${d.code} »` };
    return [this.act.edit(ref, () => this.edit(d)), this.act.remove(ref, () => this.load())];
  }
}
