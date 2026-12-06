import { xlsxBytes, zip } from './download-xlsx';

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe('xlsx export', () => {
  it('writes a stored zip with the right checksum', () => {
    const out = zip([['a.txt', new TextEncoder().encode('hello')]]);
    const view = new DataView(out.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint32(14, true)).toBe(0x3610a686); // CRC-32 of "hello"
    expect(view.getUint32(out.length - 22, true)).toBe(0x06054b50);
  });

  it('puts each group in its own tab, header first, text escaped', () => {
    const all = text(
      xlsxBytes([
        { name: 'Groupe 1', header: ['N°', 'Étudiant'], rows: [[1, 'BEN ALI <Yasmine> & co']] },
        { name: 'Groupe 1', header: ['N°'], rows: [] },
        { name: 'Sans/groupe', header: ['N°'], rows: [] },
      ]),
    );
    expect(all).toContain('<sheet name="Groupe 1" sheetId="1"');
    expect(all).toContain('<sheet name="Groupe 1 2" sheetId="2"');
    expect(all).toContain('<sheet name="Sans groupe" sheetId="3"');
    expect(all).toContain('BEN ALI &#60;Yasmine&#62; &#38; co');
    expect(all).toContain('<c r="A2"><v>1</v></c>');
    expect(all).toContain('<c r="B1" t="inlineStr" s="1">');
  });
});
