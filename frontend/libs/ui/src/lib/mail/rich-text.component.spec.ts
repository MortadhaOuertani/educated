import { normalizeUrl, plainText, toHtml } from './rich-text.component';

describe('rich text helpers', () => {
  it('accepts web and mail addresses only', () => {
    expect(normalizeUrl('unitek.tn')).toBe('https://unitek.tn/');
    expect(normalizeUrl('https://unitek.tn/actualites')).toBe('https://unitek.tn/actualites');
    expect(normalizeUrl('contact@unitek.tn')).toBe('mailto:contact@unitek.tn');
    expect(normalizeUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeUrl('bonjour')).toBeNull();
    expect(normalizeUrl('  ')).toBeNull();
  });

  it('keeps the line breaks of a text written before the editor, escaped', () => {
    expect(toHtml('Bonjour\nà tous <3')).toBe('Bonjour<br>à tous &#60;3');
    expect(toHtml('<b>Déjà</b> formaté')).toBe('<b>Déjà</b> formaté');
  });

  it('gives the words of a formatted text', () => {
    expect(plainText('<p><b>Important</b> : <a href="https://x.tn">lien</a></p><ul><li>un</li><li>deux</li></ul>')).toBe(
      'Important : lien un deux',
    );
    expect(plainText(null)).toBe('');
    expect(plainText('Sans balise')).toBe('Sans balise');
  });
});
