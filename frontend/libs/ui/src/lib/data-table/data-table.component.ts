import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  Directive,
  TemplateRef,
  computed,
  contentChild,
  contentChildren,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { valueAt } from '../filter-bar/filter-bar.model';
import { PAGE_SIZES, RECORD_NUMBER, TableColumn, TableQuery, TableSort, nextSort, pageRange } from './data-table.model';

/** A custom cell for the column `eduCell`: `<ng-template eduCell="name" let-row>…</ng-template>`. */
@Directive({ selector: 'ng-template[eduCell]' })
export class TableCellDirective {
  readonly key = input.required<string>({ alias: 'eduCell' });
  readonly template = inject(TemplateRef);
}

/** The buttons at the end of each row (column « Actions »): `<ng-template eduRowActions let-row>…</ng-template>`. */
@Directive({ selector: 'ng-template[eduRowActions]' })
export class TableRowActionsDirective {
  readonly template = inject(TemplateRef);
}

/** The buttons of the selection bar, given the chosen rows' keys (every page): `<ng-template eduBulkActions let-ids>…</ng-template>`. */
@Directive({ selector: 'ng-template[eduBulkActions]' })
export class TableBulkActionsDirective {
  readonly template = inject(TemplateRef);
}

/**
 * A list's table, paged and sorted by the server: it shows `rows` (the current page) and asks for another page, page
 * size or sort through one `query` event (a sort goes back to page 0). The `#` column shows the record's
 * `recordNumber`; there are row checkboxes with a selection bar, and the row actions. With ApiService:
 *
 *   <edu-data-table [rows]="page().content" [total]="page().totalElements" [page]="query().page" [size]="query().size"
 *                   [sort]="query().sort" [loading]="loading()" (query)="query.set($event)" selectable [(selected)]="chosen" label="Classes">
 *     <ng-template eduCell="name" let-row><strong>{{ row.name.fr }}</strong></ng-template>
 *     <ng-template eduRowActions let-row><button class="icon-btn" …><edu-icon [name]="actionIcons.edit" /></button></ng-template>
 *     <ng-template eduBulkActions let-ids><button class="btn btn-danger btn-sm" (click)="remove(ids)">Supprimer la sélection</button></ng-template>
 *   </edu-data-table>
 *   load = effect(() => this.api.get<PageResponse<Row>>('/…', listParams(this.query(), this.filters())).subscribe(…))
 *
 * `selected` holds the chosen rows' keys (`rowKey`, "id" by default); it is kept across pages.
 */
@Component({
  selector: 'edu-data-table',
  imports: [IconComponent, NgTemplateOutlet, DatePipe],
  templateUrl: './data-table.component.html',
  host: { class: 'edu-data-table' },
})
export class DataTableComponent<T> {
  /** The rows of the current page. */
  readonly rows = input<T[]>([]);
  readonly columns = input<TableColumn[]>([]);
  /** Every row the filters match (PageResponse.totalElements). */
  readonly total = input(0);
  /** The page shown, from 0. */
  readonly page = input(0);
  readonly size = input<number>(PAGE_SIZES[0]);
  readonly sort = input<TableSort | null>(null);
  readonly loading = input(false);
  /** The table's accessible name (the list's title). */
  readonly label = input('');
  readonly emptyText = input('Aucun élément à afficher.');
  readonly rowKey = input('id');
  readonly selectable = input(false, { transform: (value: boolean | '') => value !== false });
  readonly selected = model<unknown[]>([]);
  /** The page, size or sort the person asked for: load that page and give it back through the inputs. */
  readonly query = output<TableQuery>();

  private readonly cells = contentChildren(TableCellDirective);
  protected readonly actions = contentChild(TableRowActionsDirective);
  protected readonly bulk = contentChild(TableBulkActionsDirective);

  protected readonly pageSizes = PAGE_SIZES;
  protected readonly recordNumber = RECORD_NUMBER;
  protected readonly skeleton = [0, 1, 2, 3, 4];
  protected readonly pageCount = computed(() => Math.max(Math.ceil(this.total() / this.size()), 1));
  protected readonly range = computed(() => pageRange(this.page(), this.total(), this.size()));
  protected readonly colCount = computed(
    () => this.columns().length + 1 + (this.selectable() ? 1 : 0) + (this.actions() ? 1 : 0),
  );
  protected readonly cols = computed(() => Array.from({ length: this.colCount() }, (_, i) => i));

  private readonly chosen = computed(() => new Set(this.selected()));
  protected readonly pageChecked = computed(() => {
    const checked = this.rows().filter((row) => this.chosen().has(this.key(row))).length;
    return checked === 0 ? 'none' : checked === this.rows().length ? 'all' : 'some';
  });

  protected key(row: T): unknown {
    return valueAt(row, this.rowKey()) ?? row;
  }

  protected value(row: T, key: string): unknown {
    return valueAt(row, key);
  }

  protected text(row: T, column: TableColumn): string {
    const value = valueAt(row, column.key);
    if (value === null || value === undefined || value === '') {
      return '—';
    }
    return column.labels?.[String(value)] ?? String(value);
  }

  protected cell(key: string): TemplateRef<unknown> | null {
    return this.cells().find((cell) => cell.key() === key)?.template ?? null;
  }

  protected sortBy(key: string): void {
    this.query.emit({ page: 0, size: this.size(), sort: nextSort(this.sort(), key) });
  }

  protected ariaSort(key: string): 'ascending' | 'descending' | 'none' {
    const sort = this.sort();
    return sort?.key !== key ? 'none' : sort.dir === 'asc' ? 'ascending' : 'descending';
  }

  protected setSize(size: string): void {
    this.query.emit({ page: 0, size: Number(size), sort: this.sort() });
  }

  protected go(step: number): void {
    this.query.emit({ page: this.page() + step, size: this.size(), sort: this.sort() });
  }

  protected isSelected(row: T): boolean {
    return this.chosen().has(this.key(row));
  }

  protected toggle(row: T): void {
    const key = this.key(row);
    this.selected.update((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]));
  }

  /** The header box: checks every row of the page, or unchecks them when all are checked. */
  protected togglePage(): void {
    const keys = this.rows().map((row) => this.key(row));
    this.selected.update((chosen) =>
      this.pageChecked() === 'all'
        ? chosen.filter((k) => !keys.includes(k))
        : [...chosen, ...keys.filter((k) => !chosen.includes(k))],
    );
  }

  protected clearSelection(): void {
    this.selected.set([]);
  }
}
