import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, SESSION_TYPE, SessionService, errorMessage } from '@edu/core';
import {
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  ModalComponent,
  applyFilters,
  optionsOf,
  RowAction,
  RowActionsComponent,
  EmptyStateComponent,
} from '@edu/ui';
import { LineRowComponent } from '../../shared/line-row.component';
import { RecordActions } from '../../shared/record-actions.service';

interface SessionKind {
  id: string;
  name: string;
  color: string;
  category: string;
  active?: boolean;
}

const PATH = '/emploidutemps/session-kinds';

/** Types séances: a name, a colour for the calendar and a category (cours, TD, TP, projet). */
@Component({
  selector: 'edu-session-kinds-page',
  imports: [
    EmptyStateComponent,
    RowActionsComponent,
    LineRowComponent,
    FormsModule,
    IconComponent,
    ModalComponent,
    FilterBarComponent,
  ],
  templateUrl: './session-kinds.page.html',
})
export class SessionKindsPage {
  protected readonly session = inject(SessionService);
  protected readonly act = inject(RecordActions);
  private readonly api = inject(ApiService);

  /** The categories of this screen; a lecture category is named « Cours intégré » here only. */
  protected readonly categories: Record<string, string> = { ...SESSION_TYPE, LECTURE: 'Cours intégré' };
  protected readonly categoryCodes = Object.keys(SESSION_TYPE);
  protected readonly kinds = signal<SessionKind[]>([]);
  protected readonly filters = signal<FilterValues>({});
  protected readonly fields: FilterField[] = [
    { key: 'name', label: 'Nom' },
    { key: 'category', label: 'Catégorie séance', type: 'select', options: optionsOf(this.categories) },
  ];
  protected readonly shown = computed(() => applyFilters(this.kinds(), this.fields, this.filters()));
  protected readonly open = signal(false);
  protected readonly editId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected form = { name: '', color: '#2563eb', category: 'LECTURE' };

  constructor() {
    this.load();
  }

  protected edit(kind?: SessionKind): void {
    this.form = kind
      ? { name: kind.name, color: kind.color, category: kind.category }
      : { name: '', color: '#2563eb', category: 'LECTURE' };
    this.editId.set(kind?.id ?? null);
    this.open.set(true);
  }

  protected save(): void {
    const id = this.editId();
    const request = id ? this.api.put(`${PATH}/${id}`, this.form) : this.api.post(PATH, this.form);
    request.subscribe({
      next: () => {
        this.open.set(false);
        this.error.set(null);
        this.notice.set(id ? 'Type de séance modifié.' : 'Type de séance ajouté.');
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private load(): void {
    this.api.get<SessionKind[]>(PATH).subscribe({
      next: (list) => this.kinds.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected kindActions(k: SessionKind): (RowAction | null)[] {
    const ref = { type: 'SessionKind', id: k.id, what: `le type de séance « ${k.name} »` };
    const done = () => this.load();
    return [
      this.act.edit(ref, () => this.edit(k)),
      this.act.activation(ref, k.active ?? true, done),
      this.act.remove(ref, done),
    ];
  }
}
