import { Component, Directive, ElementRef, OnInit, computed, input, model, signal, viewChild } from '@angular/core';

/*
 * The shadcn/ui pieces, in Angular: the same look (theme variables of `.ui-theme`, styles/components/_shadcn.scss)
 * on native elements, so forms, keyboard and screen readers work as usual. A page opts in with class="ui-theme".
 */

export type UiButtonVariant = 'default' | 'outline' | 'ghost' | 'dark' | 'destructive';
export type UiButtonSize = 'default' | 'sm' | 'icon';

/** Button: <button eduButton variant="outline" size="sm">. */
@Directive({
  selector: 'button[eduButton], a[eduButton]',
  host: { '[class]': 'classes()' },
})
export class UiButton {
  readonly variant = input<UiButtonVariant>('default');
  readonly size = input<UiButtonSize>('default');
  protected readonly classes = computed(() => `ui-btn ui-btn-${this.variant()} ui-btn-size-${this.size()}`);
}

/** Input: <input eduInput>. */
@Directive({ selector: 'input[eduInput], textarea[eduInput]', host: { class: 'ui-input' } })
export class UiInput {}

/** Select: a native <select eduSelect> (the phone's own picker on phones). */
@Directive({ selector: 'select[eduSelect]', host: { class: 'ui-select' } })
export class UiSelect {}

/** Checkbox: <input type="checkbox" eduCheckbox>. */
@Directive({ selector: 'input[type=checkbox][eduCheckbox]', host: { class: 'ui-checkbox' } })
export class UiCheckbox {}

/** Card: <section eduCard>. */
@Directive({ selector: '[eduCard]', host: { class: 'ui-card' } })
export class UiCard {}

/** Table: <table eduTable>; its header cells and rows take the shadcn look. */
@Directive({ selector: 'table[eduTable]', host: { class: 'ui-table' } })
export class UiTable {}

/** Form field: <label eduField>Libellé<input eduInput></label>. */
@Directive({ selector: 'label[eduField]', host: { class: 'ui-field' } })
export class UiField {}

export type UiBadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'muted' | 'neutral';

/** Badge: a status with its coloured dot (the colour is never the only sign: the text says it). */
@Component({
  selector: 'edu-ui-badge',
  host: { '[class]': '"ui-badge ui-badge-" + tone()' },
  templateUrl: './badge.html',
})
export class UiBadge {
  readonly tone = input<UiBadgeTone>('neutral');
}

export interface UiTab {
  id: string;
  label: string;
  count?: number | null;
}

/** Tabs: the views of a list. Arrow keys move between tabs, as in shadcn. */
@Component({
  selector: 'edu-ui-tabs',
  templateUrl: './tabs.html',
})
export class UiTabs {
  readonly tabs = input.required<UiTab[]>();
  readonly label = input('Vues');
  readonly value = model.required<string>();

  protected move(event: KeyboardEvent, index: number): void {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) {
      return;
    }
    event.preventDefault();
    const tabs = this.tabs();
    const next = tabs[(index + step + tabs.length) % tabs.length];
    this.value.set(next.id);
    const list = (event.currentTarget as HTMLElement).parentElement;
    (list?.children[tabs.indexOf(next)] as HTMLElement | undefined)?.focus();
  }
}

export interface UiMenuItem {
  label: string;
  run: () => void;
  danger?: boolean;
  /** A line above the item, to set it apart (a destructive action at the end). */
  separated?: boolean;
  disabled?: boolean;
}

/**
 * DropdownMenu: a ⋯ button opening a menu of actions (native popover, so it is never cut by a scrolling table).
 * Arrow keys move between items, Escape closes and gives the focus back.
 */
@Component({
  selector: 'edu-ui-menu',
  templateUrl: './dropdown-menu.html',
  host: { class: 'ui-dropdown' },
})
export class UiDropdownMenu {
  readonly items = input.required<UiMenuItem[]>();
  readonly label = input('Actions');
  protected readonly open = signal(false);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');

  protected toggle(): void {
    const menu = this.menu().nativeElement;
    if (this.open()) {
      menu.hidePopover();
      return;
    }
    // Below the button, right-aligned with it; above it when there is no room below.
    const box = this.trigger().nativeElement.getBoundingClientRect();
    menu.showPopover();
    const height = menu.offsetHeight;
    const below = box.bottom + 4 + height <= window.innerHeight;
    menu.style.top = `${below ? box.bottom + 4 : Math.max(8, box.top - 4 - height)}px`;
    menu.style.left = `${Math.max(8, box.right - menu.offsetWidth)}px`;
    menu.querySelector<HTMLElement>('[role=menuitem]:not(:disabled)')?.focus();
  }

  protected onToggle(event: Event): void {
    const opened = (event as ToggleEvent).newState === 'open';
    this.open.set(opened);
    if (!opened && this.menu().nativeElement.contains(document.activeElement)) {
      this.trigger().nativeElement.focus();
    }
  }

  protected keys(event: KeyboardEvent): void {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!step) {
      return;
    }
    event.preventDefault();
    const items = [...this.menu().nativeElement.querySelectorAll<HTMLElement>('[role=menuitem]:not(:disabled)')];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + step + items.length) % items.length]?.focus();
  }

  protected pick(item: UiMenuItem): void {
    this.menu().nativeElement.hidePopover();
    item.run();
  }
}

export interface UiColumn {
  key: string;
  label: string;
  /** A column that cannot be hidden (the record's name). */
  fixed?: boolean;
}

/**
 * Columns: the table-columns button and its menu of check boxes, to show more or fewer columns. The choice is kept
 * in this browser under `storageKey`.
 */
@Component({
  selector: 'edu-ui-columns',
  templateUrl: './columns.html',
  host: { class: 'ui-dropdown' },
})
export class UiColumns implements OnInit {
  readonly columns = input.required<UiColumn[]>();
  /** The keys shown. */
  readonly visible = model.required<string[]>();
  readonly storageKey = input<string | null>(null);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');
  private restored = false;

  protected isOn(key: string): boolean {
    return this.visible().includes(key);
  }

  protected toggle(key: string): void {
    const next = this.isOn(key) ? this.visible().filter((k) => k !== key) : [...this.visible(), key];
    this.visible.set(
      this.columns()
        .map((c) => c.key)
        .filter((k) => next.includes(k)),
    );
    this.save();
  }

  protected open(): void {
    this.restore();
    const menu = this.menu().nativeElement;
    const box = this.trigger().nativeElement.getBoundingClientRect();
    menu.showPopover();
    menu.style.top = `${Math.min(box.bottom + 4, window.innerHeight - menu.offsetHeight - 8)}px`;
    menu.style.left = `${Math.max(8, box.right - menu.offsetWidth)}px`;
  }

  /** The choice kept in this browser, read once (a page calls it at start through `restoreColumns`). */
  restore(): void {
    if (this.restored) {
      return;
    }
    this.restored = true;
    const key = this.storageKey();
    if (!key) {
      return;
    }
    try {
      const kept = JSON.parse(localStorage.getItem(`edu.columns.${key}`) ?? 'null') as string[] | null;
      if (Array.isArray(kept)) {
        const known = this.columns().map((c) => c.key);
        const fixed = this.columns()
          .filter((c) => c.fixed)
          .map((c) => c.key);
        this.visible.set(known.filter((k) => kept.includes(k) || fixed.includes(k)));
      }
    } catch {
      // No storage: the default columns.
    }
  }

  private save(): void {
    const key = this.storageKey();
    if (!key) {
      return;
    }
    try {
      localStorage.setItem(`edu.columns.${key}`, JSON.stringify(this.visible()));
    } catch {
      // No storage: the choice lasts until the page is left.
    }
  }

  ngOnInit(): void {
    this.restore();
  }
}

/** Everything a page imports to use the shadcn look. */
export const UI_SHADCN = [
  UiButton,
  UiInput,
  UiSelect,
  UiCheckbox,
  UiCard,
  UiTable,
  UiField,
  UiBadge,
  UiTabs,
  UiDropdownMenu,
  UiColumns,
] as const;
