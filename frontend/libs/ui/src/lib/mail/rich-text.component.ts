import { Component, ElementRef, SecurityContext, effect, inject, input, model, signal, viewChild } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

/** The colours offered for text: readable on white, distinct from each other. */
export const RICH_TEXT_COLORS = [
  { value: '#111827', label: 'Noir' },
  { value: '#4b5563', label: 'Gris' },
  { value: '#dc2626', label: 'Rouge' },
  { value: '#ea580c', label: 'Orange' },
  { value: '#ca8a04', label: 'Jaune foncé' },
  { value: '#16a34a', label: 'Vert' },
  { value: '#2563eb', label: 'Bleu' },
  { value: '#7c3aed', label: 'Violet' },
];

/** Text sizes, as the browser's font sizes 1 to 7. */
export const RICH_TEXT_SIZES = [
  { value: '2', label: 'Petit' },
  { value: '3', label: 'Normal' },
  { value: '5', label: 'Grand' },
  { value: '6', label: 'Très grand' },
];

type Mark = 'bold' | 'italic' | 'underline' | 'strikeThrough' | 'insertUnorderedList' | 'insertOrderedList';

/**
 * A text field with formatting, for a message or an actualité: bold, italic, underline, strike, colour, size, lists
 * and links (a name and an address). The value is HTML; the server cleans it again before storing it.
 */
@Component({
  selector: 'edu-rich-text',
  templateUrl: './rich-text.component.html',
})
export class RichTextComponent {
  private readonly sanitizer = inject(DomSanitizer);

  readonly value = model('');
  readonly placeholder = input('');
  readonly inputId = input('rt-' + Math.random().toString(36).slice(2, 8));
  readonly label = input('Texte');
  readonly invalid = input(false);

  private readonly area = viewChild.required<ElementRef<HTMLDivElement>>('area');
  protected readonly colors = RICH_TEXT_COLORS;
  protected readonly sizes = RICH_TEXT_SIZES;
  protected readonly active = signal<Record<string, boolean>>({});
  protected readonly panel = signal<'color' | 'link' | null>(null);
  protected readonly size = signal('3');
  protected linkText = '';
  protected linkUrl = '';
  protected readonly linkError = signal<string | null>(null);
  /** Where the caret was before a button or a panel took the focus. */
  private range: Range | null = null;

  constructor() {
    // Writes the value into the field when it comes from outside (a draft, a reset), not while typing.
    effect(() => {
      const html = this.value() ?? '';
      const el = this.area().nativeElement;
      if (el.innerHTML !== html) {
        el.innerHTML = this.sanitizer.sanitize(SecurityContext.HTML, toHtml(html)) ?? '';
      }
    });
  }

  protected changed(): void {
    const el = this.area().nativeElement;
    // An emptied field keeps a lone <br>: it is empty.
    this.value.set(el.textContent?.trim() || el.querySelector('img') ? el.innerHTML : '');
    this.remember();
  }

  /** Keeps the caret and shows which marks apply there. */
  protected remember(): void {
    const sel = document.getSelection();
    const el = this.area().nativeElement;
    if (sel && sel.rangeCount && el.contains(sel.anchorNode)) {
      this.range = sel.getRangeAt(0).cloneRange();
      const marks: Mark[] = ['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList'];
      this.active.set(Object.fromEntries(marks.map((m) => [m, document.queryCommandState(m)])));
      const size = document.queryCommandValue('fontSize');
      this.size.set(this.sizes.some((s) => s.value === size) ? size : '3');
    }
  }

  protected mark(command: Mark): void {
    this.run(command);
  }

  protected setColor(color: string | null): void {
    this.panel.set(null);
    this.run('foreColor', color ?? '#111827');
  }

  protected setSize(size: string): void {
    this.run('fontSize', size);
  }

  protected clearFormat(): void {
    this.run('removeFormat');
    this.run('unlink');
  }

  protected openLink(): void {
    this.linkText = this.range?.toString() ?? '';
    this.linkUrl = '';
    this.linkError.set(null);
    this.panel.set(this.panel() === 'link' ? null : 'link');
  }

  protected insertLink(): void {
    const url = normalizeUrl(this.linkUrl);
    if (!url) {
      this.linkError.set('Indiquez une adresse valide, par exemple https://unitek.tn.');
      return;
    }
    const text = this.linkText.trim() || url;
    this.panel.set(null);
    this.run('insertHTML', `<a href="${escapeHtml(url)}" target="_blank">${escapeHtml(text)}</a>&nbsp;`);
  }

  protected togglePanel(name: 'color'): void {
    this.panel.set(this.panel() === name ? null : name);
  }

  private run(command: string, arg?: string): void {
    const el = this.area().nativeElement;
    el.focus();
    const sel = document.getSelection();
    if (this.range && sel) {
      sel.removeAllRanges();
      sel.addRange(this.range);
    }
    document.execCommand('styleWithCSS', false, 'false');
    document.execCommand(command, false, arg);
    this.changed();
  }
}

/** A text written before the editor (no tag) keeps its line breaks. */
export function toHtml(text: string | null | undefined): string {
  if (!text) {
    return '';
  }
  return /<[a-z][\s\S]*>/i.test(text) ? text : escapeHtml(text).replace(/\r?\n/g, '<br>');
}

/** The words of a formatted text, for a list line or a preview. */
export function plainText(html: string | null | undefined): string {
  if (!html) {
    return '';
  }
  if (!/<[a-z][\s\S]*>/i.test(html)) {
    return html;
  }
  const doc = new DOMParser().parseFromString(html.replace(/<br\s*\/?>|<\/(p|div|li)>/gi, '$& '), 'text/html');
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** "unitek.tn" → "https://unitek.tn"; only web and mail addresses are accepted. */
export function normalizeUrl(raw: string): string | null {
  const text = raw.trim();
  if (!text) {
    return null;
  }
  const withScheme = /^(https?:|mailto:)/i.test(text) ? text : text.includes('@') ? 'mailto:' + text : 'https://' + text;
  try {
    const url = new URL(withScheme);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) && (url.protocol === 'mailto:' || url.hostname.includes('.'))
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
