import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DataTableComponent, TableBulkActionsDirective, TableCellDirective } from './data-table.component';
import { TableColumn, TableQuery, listParams, nextSort, pageRange } from './data-table.model';

interface Row {
  id: string;
  recordNumber: number | null;
  name: string;
  credits: number;
  status: string;
}

const all: Row[] = Array.from({ length: 60 }, (_, i) => ({
  id: `r${i}`,
  recordNumber: i + 1,
  name: `Élève ${i}`,
  credits: i,
  status: i % 2 ? 'PUBLISHED' : 'DRAFT',
}));

/** Plays the server: gives back the asked page, reversed when sorted descending. */
@Component({
  imports: [DataTableComponent, TableCellDirective, TableBulkActionsDirective],
  template: `
    <edu-data-table
      [rows]="rows()"
      [columns]="columns"
      [total]="total()"
      [page]="query().page"
      [size]="query().size"
      [sort]="query().sort"
      [loading]="loading()"
      (query)="asked.push($event); query.set($event)"
      selectable
      [(selected)]="selected"
      label="Élèves"
    >
      <ng-template eduCell="name" let-row
        ><strong class="custom">{{ row.name }}</strong></ng-template
      >
      <ng-template eduBulkActions let-ids
        ><button id="bulk">Supprimer {{ ids.length }}</button></ng-template
      >
    </edu-data-table>
  `,
})
class HostComponent {
  data = signal(all);
  loading = signal(false);
  selected = signal<unknown[]>([]);
  asked: TableQuery[] = [];
  last = () => this.asked[this.asked.length - 1];
  query = signal<TableQuery>({ page: 0, size: 25, sort: null });
  total = computed(() => this.data().length);
  rows = computed(() => {
    const { page, size, sort } = this.query();
    const rows = sort?.dir === 'desc' ? [...this.data()].reverse() : this.data();
    return rows.slice(page * size, (page + 1) * size);
  });
  columns: TableColumn[] = [
    { key: 'name', label: 'Nom' },
    { key: 'credits', label: 'Crédits', type: 'number', sortable: true },
    { key: 'status', label: 'Statut', type: 'badge', labels: { PUBLISHED: 'Publié' }, tones: { PUBLISHED: 'success' } },
  ];
}

describe('data table model', () => {
  it('cycles the sort: ascending, descending, none', () => {
    const asc = nextSort(null, 'name');
    expect(asc).toEqual({ key: 'name', dir: 'asc' });
    expect(nextSort(asc, 'name')).toEqual({ key: 'name', dir: 'desc' });
    expect(nextSort({ key: 'name', dir: 'desc' }, 'name')).toBeNull();
    expect(nextSort({ key: 'name', dir: 'desc' }, 'credits')).toEqual({ key: 'credits', dir: 'asc' });
  });

  it('says the range', () => {
    expect(pageRange(0, 132, 25)).toBe('1–25 sur 132');
    expect(pageRange(5, 132, 25)).toBe('126–132 sur 132');
    expect(pageRange(0, 0, 25)).toBe('0 sur 0');
  });

  it('turns the query and the filters into the list endpoint params', () => {
    const query: TableQuery = { page: 2, size: 50, sort: { key: 'name', dir: 'desc' } };
    expect(listParams(query, { q: ' ali ', status: 'DRAFT', date: '' })).toEqual({
      q: 'ali',
      status: 'DRAFT',
      page: 2,
      size: 50,
      sort: 'name,desc',
    });
    expect(listParams({ page: 0, size: 25, sort: null })).toEqual({ page: 0, size: 25 });
    // a filter can never replace the paging
    expect(listParams({ page: 1, size: 25, sort: null }, { page: '9' })['page']).toBe(1);
  });
});

describe('DataTableComponent', () => {
  function render() {
    const fixture = TestBed.configureTestingModule({ imports: [HostComponent] }).createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const host = fixture.componentInstance;
    const bodyRows = () => Array.from(el.querySelectorAll('tbody tr'));
    const numbers = () => bodyRows().map((tr) => tr.querySelector('td.dt-number')?.textContent?.trim());
    const click = (target: Element | null) => {
      (target as HTMLElement).click();
      fixture.detectChanges();
    };
    return { fixture, el, host, bodyRows, numbers, click };
  }

  it('shows the record number, custom cells and badges', () => {
    const { el, numbers, host, fixture } = render();
    expect(numbers().slice(0, 2)).toEqual(['1', '2']);
    expect(el.querySelector('tbody .custom')?.textContent).toBe('Élève 0');
    expect(el.querySelector('tbody tr:nth-child(2) .badge')?.className).toContain('badge-success');
    expect(el.querySelector('tbody tr:nth-child(2) .badge')?.textContent).toBe('Publié');
    host.data.set([{ ...all[0], recordNumber: null }]);
    fixture.detectChanges();
    expect(numbers()).toEqual(['—']);
  });

  it('asks the server for a sort from page 0, and says it in aria-sort', () => {
    const { el, host, numbers, click, fixture } = render();
    host.query.set({ page: 1, size: 25, sort: null });
    fixture.detectChanges();
    const header = () => el.querySelectorAll('thead th')[3]; // check, #, Nom, Crédits
    click(header().querySelector('button'));
    expect(host.last()).toEqual({ page: 0, size: 25, sort: { key: 'credits', dir: 'asc' } });
    expect(header().getAttribute('aria-sort')).toBe('ascending');
    click(header().querySelector('button'));
    expect(host.last()?.sort).toEqual({ key: 'credits', dir: 'desc' });
    expect(header().getAttribute('aria-sort')).toBe('descending');
    expect(numbers()[0]).toBe('60');
    click(header().querySelector('button'));
    expect(host.last()?.sort).toBeNull();
    click(el.querySelectorAll('thead th')[1].querySelector('button'));
    expect(host.last()?.sort).toEqual({ key: 'recordNumber', dir: 'asc' });
  });

  it('asks for the next page and another page size', () => {
    const { el, host, bodyRows, numbers, click, fixture } = render();
    expect(bodyRows()).toHaveLength(25);
    expect(el.querySelector('.dt-range')?.textContent).toBe('1–25 sur 60');
    const next = () => el.querySelector('[aria-label="Page suivante"]') as HTMLButtonElement;
    click(next());
    expect(host.last()).toEqual({ page: 1, size: 25, sort: null });
    expect(numbers()[0]).toBe('26');
    click(next());
    expect(bodyRows()).toHaveLength(10);
    expect(next().disabled).toBe(true);
    const select = el.querySelector('.dt-size select') as HTMLSelectElement;
    select.value = '100';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(host.last()).toEqual({ page: 0, size: 100, sort: null });
    expect(bodyRows()).toHaveLength(60);
    expect(el.querySelector('.dt-range')?.textContent).toBe('1–60 sur 60');
  });

  it('selects rows and whole pages, kept across pages, and shows the selection bar', () => {
    const { el, host, click } = render();
    expect(el.querySelector('.dt-bulk')).toBeNull();
    click(el.querySelector('tbody tr:nth-child(3) input[type=checkbox]'));
    expect(host.selected()).toEqual(['r2']);
    expect(el.querySelector('.dt-bulk-count')?.textContent?.trim()).toBe('1 ligne sélectionnée');
    const pageBox = () => el.querySelector('thead input[type=checkbox]') as HTMLInputElement;
    expect(pageBox().indeterminate).toBe(true);
    click(pageBox());
    expect(host.selected()).toHaveLength(25);
    click(el.querySelector('[aria-label="Page suivante"]'));
    expect(pageBox().checked).toBe(false);
    click(el.querySelector('tbody tr input[type=checkbox]'));
    expect(el.querySelector('#bulk')?.textContent).toBe('Supprimer 26');
    click(el.querySelector('.dt-bulk .btn'));
    expect(host.selected()).toEqual([]);
  });

  it('shows the empty text, and skeleton rows while loading', () => {
    const { el, host, fixture } = render();
    host.data.set([]);
    fixture.detectChanges();
    expect(el.querySelector('td.list-empty')?.textContent).toContain('Aucun élément');
    expect(el.querySelector('.dt-range')?.textContent).toBe('0 sur 0');
    host.loading.set(true);
    fixture.detectChanges();
    expect(el.querySelectorAll('tbody tr.skeleton-row')).toHaveLength(5);
    expect(el.querySelector('td.list-empty')).toBeNull();
  });
});
