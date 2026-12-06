import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  forwardRef,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { IconComponent } from '../icon/icon.component';
import { ComboOption, filterOptions } from './combobox.model';

let nextId = 0;

/**
 * A dropdown list you can type in: the list keeps the options holding every typed word (without case or accents),
 * so typing "mohamed" shows every Mohamed. Arrow keys move, Entrée chooses, Échap closes; the cross clears the choice.
 * Follows the ARIA combobox pattern (input role="combobox" + listbox).
 *
 * Two ways to use it:
 * - in place of a <select>, keeping its <option>s and ngModel (an option with value "" gives the placeholder and
 *   makes the choice clearable):
 *     <edu-combobox inputId="teacher" name="teacher" [(ngModel)]="teacherId" required>
 *       <option value="">Choisir…</option> @for (t of teachers(); …) { <option [value]="t.id">{{ … }}</option> }
 *     </edu-combobox>
 * - with a list: <edu-combobox [options]="…" [(value)]="…" allLabel="Tous les enseignants" />.
 */
@Component({
  selector: 'edu-combobox',
  imports: [IconComponent],
  templateUrl: './combobox.component.html',
  host: {
    class: 'edu-combobox',
    '[class.open]': 'open()',
    '[class.is-disabled]': 'isDisabled()',
    '(focusout)': 'leave($event)',
  },
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ComboboxComponent), multi: true }],
})
export class ComboboxComponent implements ControlValueAccessor {
  readonly options = input<ComboOption[]>([]);
  readonly value = model('');
  /** Shown when nothing is chosen (by default the text of the <option value="">). */
  readonly allLabel = input('');
  readonly inputId = input(`edu-combobox-${nextId++}`);
  readonly disabled = input(false);
  /**
   * Filter mode: the list of suggestions opens only once the person starts typing (Flèche bas still opens it all).
   */
  readonly suggestOnType = input(false);
  /** The name read by screen readers when no <label for> points at the field. */
  readonly ariaLabel = input<string | null>(null);

  /** The <option>s put inside the tag, read from the page (they are not shown themselves). */
  private readonly projected = signal<ComboOption[]>([]);
  private readonly formDisabled = signal(false);
  protected readonly isDisabled = computed(() => this.disabled() || this.formDisabled());

  protected readonly items = computed(() =>
    this.options().length > 0 ? this.options() : this.projected().filter((o) => o.value !== ''),
  );
  private readonly emptyOption = computed(() => this.projected().find((o) => o.value === '') ?? null);
  protected readonly placeholder = computed(() => this.allLabel() || this.emptyOption()?.label || 'Choisir…');
  /** A choice can be cleared when "nothing" is a valid answer (a list mode filter, or an <option value="">). */
  protected readonly clearable = computed(() => this.options().length > 0 || this.emptyOption() !== null);

  protected readonly listId = computed(() => `${this.inputId()}-list`);
  protected readonly open = signal(false);
  protected readonly query = signal('');
  /** Whether the person typed since the list opened: until then the list shows every option. */
  private readonly typing = signal(false);
  protected readonly active = signal(0);

  protected readonly selected = computed(() => this.items().find((o) => o.value === this.value()) ?? null);
  protected readonly shown = computed(() => (this.typing() ? filterOptions(this.items(), this.query()) : this.items()));
  /** What the input shows: the typed text while searching, otherwise the chosen label. */
  protected readonly text = computed(() =>
    this.typing() ? this.query() : (this.selected()?.label ?? ''),
  );

  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  private readonly source = viewChild.required<ElementRef<HTMLElement>>('source');

  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const source = this.source().nativeElement;
      const read = () =>
        this.projected.set(
          Array.from(source.querySelectorAll('option')).map((o) => ({ value: o.value, label: o.text.trim() })),
        );
      read();
      const observer = new MutationObserver(read);
      observer.observe(source, { childList: true, subtree: true, attributes: true, characterData: true });
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  writeValue(value: unknown): void {
    this.value.set(value === null || value === undefined ? '' : String(value));
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.formDisabled.set(disabled);
  }

  /** Opens the list (focus, click); in filter mode only the keyboard (`force`) opens it before typing. */
  protected show(force = false): void {
    if (this.isDisabled()) {
      return;
    }
    this.typing.set(false);
    this.query.set('');
    if (this.suggestOnType() && !force) {
      return;
    }
    this.active.set(
      Math.max(
        0,
        this.items().findIndex((o) => o.value === this.value()),
      ),
    );
    this.open.set(true);
  }

  protected type(text: string): void {
    this.query.set(text);
    this.typing.set(true);
    this.active.set(0);
    // Filter mode: suggestions only while there is text to match.
    this.open.set(!this.suggestOnType() || text.trim() !== '');
  }

  protected choose(option: ComboOption | null): void {
    const value = option?.value ?? '';
    this.open.set(false);
    this.typing.set(false);
    if (value !== this.value()) {
      this.value.set(value);
      this.onChange(value);
    }
  }

  protected clear(): void {
    this.choose(null);
    this.field().nativeElement.focus();
  }

  protected key(event: KeyboardEvent): void {
    const count = this.shown().length;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault();
        if (!this.open()) {
          this.show(true);
          return;
        }
        this.active.update((i) => (count === 0 ? 0 : (i + (event.key === 'ArrowDown' ? 1 : count - 1)) % count));
        this.scrollToActive();
        break;
      case 'Enter':
        if (this.open() && count > 0) {
          event.preventDefault();
          this.choose(this.shown()[Math.min(this.active(), count - 1)]);
        }
        break;
      case 'Escape':
        if (this.open()) {
          event.preventDefault();
          event.stopPropagation(); // inside a pop-up, Échap closes the list, not the pop-up
          this.open.set(false);
          this.typing.set(false);
        }
        break;
    }
  }

  /** Focus left the whole component (not just moved to the clear button): close without changing the choice. */
  protected leave(event: FocusEvent): void {
    const host = event.currentTarget as HTMLElement | null;
    if (!host?.contains(event.relatedTarget as Node | null)) {
      this.open.set(false);
      this.typing.set(false);
      this.onTouched();
    }
  }

  protected optionId(index: number): string {
    return `${this.listId()}-${index}`;
  }

  private scrollToActive(): void {
    queueMicrotask(() =>
      this.list()
        ?.nativeElement.querySelector(`#${this.optionId(this.active())}`)
        ?.scrollIntoView({ block: 'nearest' }),
    );
  }
}
