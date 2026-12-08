import { Component, computed, effect, inject, input, model, signal, untracked } from '@angular/core';
import { ApiService } from '@edu/core';
import { IconComponent } from '../icon/icon.component';
import { initialsOf } from '../shell/shell.model';
import {
  Picker,
  PickerOption,
  Reach,
  norm,
  plural,
  reachBreakdown,
} from './mail.model';

/** How many choices the « À » list shows at once. */
const SHOWN = 30;

/**
 * The recipients of a message or an actualité, at the top of the form: « Pour » picks the kind (students,
 * teachers, staff…), « À » is a field with a drop-down list to search any group or person of that kind, and
 * « Groupes » offers its levels, specialities and classes in drop-down lists. Only what the signed-in person may
 * choose is offered (GET /me/recipients). Under it, how many different people will receive it: each person once.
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
  /** "message", "news" or "meeting": only changes the wording ("recevront" / "verront" / "seront invitées"). */
  readonly mode = input<'message' | 'news' | 'meeting'>('message');
  readonly error = input<string | null>(null);
  readonly labelId = input('to-label');

  protected readonly tab = signal<string | null>(null);
  protected readonly q = signal('');
  protected readonly listOpen = signal(false);
  protected readonly active = signal(0);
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

  /** The sections of the current kind offered as drop-down lists or buttons (groups, levels, classes). */
  protected readonly groupSections = computed(() => (this.currentTab()?.sections ?? []).filter((s) => s.kind === 'chips'));

  protected readonly searchHint = computed(() => {
    const people = this.currentTab()?.sections.find((s) => s.kind === 'search');
    return people?.placeholder ?? 'Rechercher un nom, un groupe, une classe…';
  });

  /**
   * What the « À » list shows: the choices of the current kind; once something is typed, every kind is searched
   * (a name is found without choosing « Pour » first), each section named with its kind.
   */
  private readonly matches = computed(() => {
    const words = norm(this.q().trim()).split(/\s+/).filter(Boolean);
    const tabs = words.length ? this.tabs() : this.currentTab() ? [this.currentTab()!] : [];
    const many = words.length > 0 && tabs.length > 1;
    return tabs.flatMap((tab) => tab.sections.map((s) => ({
      title: many ? `${tab.label} · ${s.title}` : s.title,
      items: s.items.filter((o) => {
        const text = norm(o.label + ' ' + (o.detail ?? ''));
        return words.every((w) => text.includes(w));
      }),
    })));
  });

  protected readonly groups = computed(() => {
    let index = 0;
    let room = SHOWN;
    const out: { title: string; items: { option: PickerOption; index: number }[] }[] = [];
    for (const s of this.matches()) {
      const items = s.items.slice(0, room).map((option) => ({ option, index: index++ }));
      room -= items.length;
      if (items.length) {
        out.push({ title: s.title, items });
      }
    }
    return out;
  });

  protected readonly flat = computed(() => this.groups().flatMap((g) => g.items.map((i) => i.option)));
  protected readonly more = computed(() =>
    Math.max(0, this.matches().reduce((t, s) => t + s.items.length, 0) - this.flat().length),
  );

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

  protected pick(o: PickerOption): void {
    this.toggle(o.key);
    this.q.set('');
    this.active.set(0);
  }

  protected addFromSelect(select: HTMLSelectElement): void {
    if (select.value && !this.isOn(select.value)) {
      this.toggle(select.value);
    }
    select.value = '';
  }

  protected key(event: KeyboardEvent): void {
    const list = this.flat();
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.listOpen.set(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.active.set((this.active() + step + list.length) % Math.max(list.length, 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const o = list[this.active()];
      if (this.listOpen() && o) {
        this.pick(o);
      }
    } else if (event.key === 'Escape') {
      this.listOpen.set(false);
    } else if (event.key === 'Backspace' && !this.q() && this.selected().length) {
      this.remove(this.selected()[this.selected().length - 1]);
    }
  }

  protected optionMeta(o: PickerOption): string {
    return o.person ? (o.detail ?? '') : plural(o.count, 'personne', 'personnes');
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
