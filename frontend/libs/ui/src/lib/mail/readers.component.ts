import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { ApiService, errorMessage } from '@edu/core';
import { initialsOf } from '../shell/shell.model';
import { ROLE_LABEL, Readers, longDate, norm } from './mail.model';

type Show = 'all' | 'unread' | 'read';

/**
 * Who received a message or an actualité, and when each one read it: a rate, Tous / Non lus / Lus, a search, then
 * the people (not read yet first). `path` is the API that answers (GET …/readers).
 */
@Component({
  selector: 'edu-readers',
  templateUrl: './readers.component.html',
})
export class ReadersComponent {
  private readonly api = inject(ApiService);

  readonly path = input.required<string>();
  readonly title = input('Destinataires');
  /** "message": lu / non lu; "news": vue / pas encore vue. */
  readonly kind = input<'message' | 'news'>('message');

  protected readonly data = signal<Readers | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly show = signal<Show>('all');
  protected readonly q = signal('');
  protected readonly initials = initialsOf;
  protected readonly roleLabel = ROLE_LABEL;

  protected readonly pct = computed(() => {
    const d = this.data();
    return d && d.total ? Math.round((d.read / d.total) * 100) : 0;
  });
  protected readonly verb = computed(() => (this.kind() === 'news' ? 'l’ont consultée' : 'l’ont lu'));
  protected readonly readWord = computed(() => (this.kind() === 'news' ? 'Vue' : 'Lu'));
  protected readonly unreadWord = computed(() => (this.kind() === 'news' ? 'Pas encore vue' : 'Non lu'));
  protected readonly chips = computed(() => {
    const d = this.data();
    const read = d?.read ?? 0;
    const total = d?.total ?? 0;
    const news = this.kind() === 'news';
    return [
      { id: 'all' as Show, label: 'Tous', n: total },
      { id: 'unread' as Show, label: news ? 'Pas vues' : 'Non lus', n: total - read },
      { id: 'read' as Show, label: news ? 'Vues' : 'Lus', n: read },
    ];
  });
  protected readonly shown = computed(() => {
    const words = norm(this.q().trim()).split(/\s+/).filter(Boolean);
    return (this.data()?.people ?? []).filter((p) => {
      const state = this.show() === 'all' || (this.show() === 'read') === !!p.readAt;
      const text = norm(p.name + ' ' + (p.detail ?? ''));
      return state && words.every((w) => text.includes(w));
    });
  });

  constructor() {
    effect(() => {
      const path = this.path();
      untracked(() => this.load(path));
    });
  }

  protected when(at: string): string {
    return longDate(at);
  }

  private load(path: string): void {
    this.data.set(null);
    this.error.set(null);
    this.api.get<Readers>(path).subscribe({
      next: (d) => this.data.set(d),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
