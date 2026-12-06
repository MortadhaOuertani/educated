import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FilterBarComponent } from './filter-bar.component';
import { FilterField, FilterValues } from './filter-bar.model';

@Component({
  imports: [FilterBarComponent],
  template: `<edu-filter-bar [fields]="fields" [(values)]="values" (filtersChange)="sent.push($event)"
    ><span id="extra">3 sur 9</span></edu-filter-bar
  >`,
})
class HostComponent {
  values = signal<FilterValues>({});
  sent: FilterValues[] = [];
  fields: FilterField[] = [
    { key: 'name', label: 'Nom' },
    {
      key: 'status',
      label: 'Statut',
      type: 'select',
      options: [
        { value: 'PUBLISHED', label: 'Publié' },
        { value: 'DRAFT', label: 'Brouillon' },
      ],
    },
    { key: 'date', label: 'Date', type: 'date' },
  ];
}

describe('FilterBarComponent', () => {
  function render(values: FilterValues = {}) {
    const fixture = TestBed.configureTestingModule({ imports: [HostComponent] }).createComponent(HostComponent);
    fixture.componentInstance.values.set(values);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    // The fields are closed at first; « Filtres » shows them.
    (el.querySelector('.filter-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
    const field = (label: string) => {
      const found = Array.from(el.querySelectorAll('label')).find((l) => l.textContent?.trim() === label);
      return el.querySelector(`[id="${found?.htmlFor}"]`) as HTMLInputElement;
    };
    const type = (input: HTMLInputElement, text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const button = (text: string) =>
      Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === text);
    return { fixture, el, field, type, button };
  }

  it('keeps the fields closed until « Filtres », which counts the filters in use', () => {
    const fixture = TestBed.configureTestingModule({ imports: [HostComponent] }).createComponent(HostComponent);
    fixture.componentInstance.values.set({ q: 'ali', status: 'DRAFT' });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.filter-fields')).toBeNull();
    expect(el.querySelector('.filter-toggle-count')?.textContent).toBe('1');
  });

  it('shows every field with its label and value, the ones in use marked', () => {
    const { field, el } = render({ status: 'PUBLISHED', date: '2026-11-22' });
    expect(field('Nom').value).toBe('');
    expect(field('Statut').value).toBe('Publié');
    expect(field('Date').value).toBe('2026-11-22');
    expect(el.querySelectorAll('.filter-field.on').length).toBe(2);
    expect(el.querySelector('#extra')?.textContent).toBe('3 sur 9');
  });

  it('sets a filter by typing in its field, and clears every filter with « Effacer les filtres »', () => {
    const { field, type, button, fixture } = render();
    expect(button('Effacer les filtres')).toBeUndefined();
    type(field('Nom'), 'trab');
    expect(fixture.componentInstance.values()).toEqual({ name: 'trab' });
    button('Effacer les filtres')?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.values()).toEqual({});
    expect(button('Effacer les filtres')).toBeUndefined();
  });

  it('sends the typed search 300 ms after the last key, a chosen date at once', () => {
    vi.useFakeTimers();
    try {
      const { el, field, type, fixture } = render({ status: 'DRAFT' });
      const search = el.querySelector('input[type=search]') as HTMLInputElement;
      for (const text of ['a', 'al', 'ali']) {
        type(search, text);
        vi.advanceTimersByTime(200);
      }
      expect(fixture.componentInstance.sent).toEqual([]);
      vi.advanceTimersByTime(100);
      expect(fixture.componentInstance.sent).toEqual([{ status: 'DRAFT', q: 'ali' }]);
      const date = field('Date');
      date.value = '2026-11-22';
      date.dispatchEvent(new Event('change'));
      expect(fixture.componentInstance.sent.slice(-1)[0]).toEqual({ status: 'DRAFT', q: 'ali', date: '2026-11-22' });
    } finally {
      vi.useRealTimers();
    }
  });
});
