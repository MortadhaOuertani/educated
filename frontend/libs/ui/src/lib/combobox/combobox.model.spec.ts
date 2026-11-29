import { filterOptions } from './combobox.model';

describe('filterOptions', () => {
  const options = [
    { value: '1', label: 'Mohamed Alouani' },
    { value: '2', label: 'Ben Salah Amira', hint: 'Informatique' },
    { value: '3', label: 'Mohamed Jaziri' },
    { value: '4', label: 'Gharbi Sonia' },
  ];
  const values = (q: string) => filterOptions(options, q).map((o) => o.value);

  it('keeps everything without text', () => {
    expect(values('  ')).toEqual(['1', '2', '3', '4']);
  });

  it('finds every option holding the word, without case', () => {
    expect(values('mohamed')).toEqual(['1', '3']);
  });

  it('needs every word, in any order, and reads the hint', () => {
    expect(values('alou moh')).toEqual(['1']);
    expect(values('informatique')).toEqual(['2']);
  });

  it('ignores accents', () => {
    expect(filterOptions([{ value: 'x', label: 'Éléonore' }], 'eleo')).toHaveLength(1);
  });
});
