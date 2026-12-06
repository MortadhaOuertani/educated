import { Component, DestroyRef, computed, inject, input, model, output, signal } from '@angular/core';
import { ComboboxComponent } from '../combobox/combobox.component';
import { IconComponent } from '../icon/icon.component';
import { FilterField, FilterValues, activeFilters } from './filter-bar.model';

/**
 * The card above a list: a search over every column and a « Filtres » button that shows every field with its label (a
 * list, a date or a text; closed at first, with the number in use), the ones in use tinted, and « Effacer les filtres ». Bind the values and filter the rows with applyFilters():
 *
 *   <edu-filter-bar [fields]="filterFields" [(values)]="filters" />
 *   shown = computed(() => applyFilters(rows(), filterFields, filters(), valueOf))
 *
 * Lists paged by the server listen to `filtersChange` instead (300 ms after the last key typed, at once for a list or
 * a date) and send the values with listParams(): `q` plus one param per filter key.
 *
 *   <edu-filter-bar [fields]="filterFields" [(values)]="filters" (filtersChange)="query.update(q => ({ ...q, page: 0 }))" />
 *
 * Whatever is put inside the tag (a count, an export button) sits beside the search.
 */
@Component({
  selector: 'edu-filter-bar',
  imports: [IconComponent, ComboboxComponent],
  templateUrl: './filter-bar.component.html',
})
export class FilterBarComponent {
  readonly fields = input<FilterField[]>([]);
  readonly values = model<FilterValues>({});
  readonly placeholder = input('Rechercher…');
  /** The values once they settle: 300 ms after typing stops, at once otherwise. */
  readonly filtersChange = output<FilterValues>();

  private static count = 0;
  protected readonly id = `edu-filters-${++FilterBarComponent.count}`;
  private typingTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.typingTimer));
  }

  /** The filters in use. */
  readonly count = computed(() => activeFilters(this.values()));
  /** The fields in use, the search aside (shown on the « Filtres » button). */
  protected readonly fieldCount = computed(() => activeFilters({ ...this.values(), q: '' }));
  /** The fields show once « Filtres » is pressed. */
  protected readonly open = signal(false);

  /** A typed text (the search, a text filter) waits for the typing to stop; a choice is sent at once. */
  protected set(key: string, value: string, typed = false): void {
    this.values.update((values) => ({ ...values, [key]: value }));
    this.settle(typed);
  }

  private settle(typed = false): void {
    clearTimeout(this.typingTimer);
    if (typed) {
      this.typingTimer = setTimeout(() => this.filtersChange.emit(this.values()), 300);
    } else {
      this.filtersChange.emit(this.values());
    }
  }

  protected reset(): void {
    this.values.set({});
    this.settle();
  }
}
