import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, SessionService, errorMessage } from '@edu/core';
import {
  CATEGORY_LABEL,
  EmptyStateComponent,
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  MeetingCategory,
  MeetingType,
  ModalComponent,
  RowAction,
  RowActionsComponent,
  applyFilters,
  optionsOf,
  toastSignal,
} from '@edu/ui';
import { LineRowComponent } from '../../shared/line-row.component';
import { RecordActions } from '../../shared/record-actions.service';

const PATH = '/reunions/types';

/**
 * Types de réunions: the code (ADM-01, ACA-03…), the label, its category, how often and with whom it meets, and how
 * many years its meetings are kept. The list can grow; a type that is no longer used is deactivated.
 */
@Component({
  selector: 'edu-meeting-types-page',
  imports: [FormsModule, EmptyStateComponent, FilterBarComponent, IconComponent, ModalComponent, RowActionsComponent, LineRowComponent],
  templateUrl: './meeting-types.page.html',
})
export class MeetingTypesPage {
  protected readonly session = inject(SessionService);
  protected readonly act = inject(RecordActions);
  private readonly api = inject(ApiService);

  protected readonly categoryLabel = CATEGORY_LABEL;
  protected readonly categories = Object.keys(CATEGORY_LABEL) as MeetingCategory[];
  protected readonly types = signal<MeetingType[]>([]);
  protected readonly filters = signal<FilterValues>({});
  protected readonly fields: FilterField[] = [
    { key: 'code', label: 'Code' },
    { key: 'label', label: 'Libellé' },
    { key: 'category', label: 'Catégorie', type: 'select', options: optionsOf(CATEGORY_LABEL) },
  ];
  protected readonly shown = computed(() => applyFilters(this.types(), this.fields, this.filters()));
  protected readonly open = signal(false);
  protected readonly editId = signal<string | null>(null);
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');
  protected form = this.empty();

  constructor() {
    this.load();
  }

  private empty() {
    return {
      code: '',
      label: '',
      category: 'GOVERNANCE' as MeetingCategory,
      frequencyHint: '',
      participantsHint: '',
      retentionYears: null as number | null,
      active: true,
    };
  }

  protected edit(t?: MeetingType): void {
    this.form = t
      ? {
          code: t.code,
          label: t.label,
          category: t.category,
          frequencyHint: t.frequencyHint ?? '',
          participantsHint: t.participantsHint ?? '',
          retentionYears: t.retentionYears,
          active: t.active,
        }
      : this.empty();
    this.editId.set(t?.id ?? null);
    this.open.set(true);
  }

  protected save(): void {
    const id = this.editId();
    const body = {
      ...this.form,
      frequencyHint: this.form.frequencyHint || null,
      participantsHint: this.form.participantsHint || null,
    };
    (id ? this.api.put(`${PATH}/${id}`, body) : this.api.post(PATH, body)).subscribe({
      next: () => {
        this.open.set(false);
        this.notice.set(id ? 'Type de réunion modifié.' : 'Type de réunion ajouté.');
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private load(): void {
    this.api.get<MeetingType[]>(PATH).subscribe({
      next: (list) => this.types.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected actions(t: MeetingType): (RowAction | null)[] {
    const ref = { type: 'MeetingType', id: t.id, what: `le type « ${t.code} »` };
    const done = () => this.load();
    return [this.act.edit(ref, () => this.edit(t)), this.act.activation(ref, t.active, done), this.act.remove(ref, done)];
  }

  protected cells(t: MeetingType): [string, string | number | null][] {
    return [
      ['Catégorie', CATEGORY_LABEL[t.category]],
      ['Fréquence', t.frequencyHint],
      ['Conservation', t.retentionYears ? `${t.retentionYears} ans` : 'Illimitée'],
    ];
  }
}
