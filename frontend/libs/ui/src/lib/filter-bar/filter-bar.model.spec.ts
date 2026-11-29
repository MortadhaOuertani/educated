import { FilterField, activeFilters, applyFilters, valueAt } from './filter-bar.model';

interface Row {
  name: string;
  status: string;
  date: string;
}

const rows: Row[] = [
  { name: 'Ben Ali Yasmine', status: 'ACTIVE', date: '2026-11-20T10:00:00' },
  { name: 'Zouari Amal', status: 'SUSPENDED', date: '2026-11-21T08:30:00' },
  { name: 'Trabelsi Mohamed', status: 'ACTIVE', date: '2026-11-21T14:00:00' },
];
const fields: FilterField[] = [
  { key: 'name', label: 'Nom' },
  {
    key: 'status',
    label: 'Statut',
    type: 'select',
    options: [
      { value: 'ACTIVE', label: 'Actif' },
      { value: 'SUSPENDED', label: 'Suspendu' },
    ],
  },
  { key: 'date', label: 'Date', type: 'date' },
];
const names = (values: Record<string, string>) =>
  applyFilters(rows, fields, values, (row, key) => row[key as keyof Row]).map((row) => row.name);

describe('applyFilters', () => {
  it('keeps every row without filters', () => {
    expect(names({})).toHaveLength(3);
  });

  it('filters on each field: text contains, select equals, date is the day', () => {
    expect(names({ name: 'zou' })).toEqual(['Zouari Amal']);
    expect(names({ status: 'ACTIVE' })).toEqual(['Ben Ali Yasmine', 'Trabelsi Mohamed']);
    expect(names({ date: '2026-11-21', status: 'ACTIVE' })).toEqual(['Trabelsi Mohamed']);
  });

  it('searches every field, select fields by their label, without accents', () => {
    expect(names({ q: 'suspendu' })).toEqual(['Zouari Amal']);
    expect(names({ q: 'actif mohamed' })).toEqual(['Trabelsi Mohamed']);
    expect(names({ q: 'yasmïne' })).toEqual(['Ben Ali Yasmine']);
  });

  it('counts the filters in use', () => {
    expect(activeFilters({ q: '', name: 'a', status: ' ' })).toBe(1);
  });
});

describe('valueAt', () => {
  it('follows a path and reads the French text', () => {
    const row = { person: { lastName: 'Zouari' }, name: { fr: 'Licence', en: null } };
    expect(valueAt(row, 'person.lastName')).toBe('Zouari');
    expect(valueAt(row, 'name')).toBe('Licence');
    expect(valueAt(row, 'missing.path')).toBeUndefined();
  });
});
