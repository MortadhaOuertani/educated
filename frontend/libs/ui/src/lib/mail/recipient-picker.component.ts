import { Component, computed, effect, inject, input, model, signal, untracked } from '@angular/core';
import { ApiService } from '@edu/core';
import { IconComponent } from '../icon/icon.component';
import { initialsOf } from '../shell/shell.model';
import {
  Picker,
  PickerOption,
  PickerSection,
  Reach,
  norm,
  plural,
  reachBreakdown,
} from './mail.model';

/** How many people of a searchable list show at once. */
const SHOWN = 8;

/**
 * The recipients of a message or an actualité: the chosen ones as chips, and a panel to add more, by kind (tabs),
 * then by group, level, class or person (a searchable list). Only what the signed-in person may choose is offered
 * (GET /me/recipients). Under it, how many different people will receive it: each person once.
 */
@Component({
  selector: 'edu-recipient-picker',
  imports: [IconComponent],
  templateUrl: './recipient-picker.component.html',
})
export class RecipientPickerComponent {
  private readonly api = inject(ApiService);

  readonly picker = input<Picker | null>(null);
  readonly selected = model<string[]>([]);
  /** "message" or "news": only changes the wording ("recevront" / "verront"). */
  readonly mode = input<'message' | 'news'>('message');
  readonly error = input<string | null>(null);
  readonly labelId = input('to-label');

  protected readonly open = signal(true);
  protected readonly tab = signal<string | null>(null);
  protected readonly queries = signal<Record<string, string>>({});
  protected readonly reach = signal<Reach | null>(null);
  protected readonly initials = initialsOf;

  private readonly options = computed(() => {
    const map = new Map<string, PickerOption>();
    for (const t of this.picker()?.tabs ?? []) {
      for (const s of t.sections) {
        s.items.forEach((o) => map.set(o.key, o));
      }
    }
    return map;
  });

  protected readonly tabs = computed(() => this.picker()?.tabs ?? []);
  protected readonly currentTab = computed(() => {
    const tabs = this.tabs();
    return tabs.find((t) => t.id === this.tab()) ?? tabs[0] ?? null;
  });

  protected readonly chips = computed(() =>
    this.selected().map((key) => {
      const o = this.options().get(key);
      return {
        key,
        label: o?.label ?? 'Destinataire',
        meta: o ? (o.person ? (o.detail ?? '') : plural(o.count, 'personne', 'personnes')) : '',
        role: o?.role ?? 'adm',
      };
    }),
  );

  protected readonly breakdown = computed(() => {
    const r = this.reach();
    return r ? reachBreakdown(r) : '';
  });

  constructor() {
    effect(() => {
      const keys = this.selected();
      untracked(() => this.count(keys));
    });
  }

  protected isOn(key: string): boolean {
    return this.selected().includes(key);
  }

  protected toggle(key: string): void {
    this.selected.update((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]));
  }

  protected remove(key: string): void {
    this.selected.update((keys) => keys.filter((k) => k !== key));
  }

  /** Selected count per tab, for its badge. */
  protected badge(tabId: string): number {
    const tab = this.tabs().find((t) => t.id === tabId);
    if (!tab) {
      return 0;
    }
    const keys = new Set(tab.sections.flatMap((s) => s.items.map((o) => o.key)));
    return this.selected().filter((k) => keys.has(k)).length;
  }

  protected query(section: PickerSection): string {
    return this.queries()[section.title] ?? '';
  }

  protected setQuery(section: PickerSection, value: string): void {
    this.queries.update((q) => ({ ...q, [section.title]: value }));
  }

  /** The people of a searchable list matching its search, chosen ones first. */
  protected found(section: PickerSection): { shown: PickerOption[]; more: number } {
    const q = norm(this.query(section).trim());
    const all = section.items.filter((o) => !q || norm(o.label + ' ' + (o.detail ?? '')).includes(q));
    const sorted = [...all.filter((o) => this.isOn(o.key)), ...all.filter((o) => !this.isOn(o.key))];
    return { shown: sorted.slice(0, SHOWN), more: Math.max(0, sorted.length - SHOWN) };
  }

  protected optionMeta(o: PickerOption): string {
    return o.person ? (o.detail ?? '') : String(o.count);
  }

  protected totalText(r: Reach): string {
    return plural(r.total, 'personne', 'personnes');
  }

  private count(keys: string[]): void {
    if (!keys.length) {
      this.reach.set(null);
      return;
    }
    this.api.post<Reach>('/me/recipients/count', { targets: keys }).subscribe({
      next: (r) => this.reach.set(r),
      error: () => this.reach.set(null),
    });
  }
}
