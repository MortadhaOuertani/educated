import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '@edu/core';
import { ComboboxComponent, Actualite, CommTabsComponent, IconComponent, ModalComponent, ReadersComponent, NEWS_STATE, NewsState, isoDay, norm, periodProgress, plural, shortDay, toastSignal } from '@edu/ui';

type StateFilter = 'all' | NewsState;
type NotifFilter = 'all' | 'yes' | 'no';

/**
 * Actualités (back-office): every actualité of the establishment with its recipients, display period, state and
 * notification; counts by state that filter the list; notify an online one, change one, or republish an expired one
 * from the history.
 */
@Component({
  selector: 'edu-news-list-page',
  imports: [ComboboxComponent, RouterLink, IconComponent, CommTabsComponent, ModalComponent, ReadersComponent],
  templateUrl: './news-list.page.html',
})
export class NewsListPage {
  private readonly api = inject(ApiService);

  protected readonly items = signal<Actualite[] | null>(null);
  protected readonly q = signal('');
  protected readonly stateF = signal<StateFilter>('all');
  protected readonly notifF = signal<NotifFilter>('all');
  protected readonly error = toastSignal('error');
  protected readonly toast = signal<string | null>(null);
  protected readonly stateLabel = NEWS_STATE;
  private readonly today = isoDay(new Date());

  protected readonly kpis = computed(() => {
    const list = this.items() ?? [];
    const n = (s: NewsState) => list.filter((x) => x.state === s).length;
    return [
      { id: 'LIVE' as NewsState, label: 'En ligne', n: n('LIVE'), hint: 'Visibles dans les applications' },
      { id: 'SCHEDULED' as NewsState, label: 'Programmées', n: n('SCHEDULED'), hint: 'Apparaîtront à leur date de début' },
      { id: 'EXPIRED' as NewsState, label: 'Expirées', n: n('EXPIRED'), hint: 'Retirées, gardées dans l’historique' },
      { id: 'DRAFT' as NewsState, label: 'Brouillons', n: n('DRAFT'), hint: 'Pas encore publiées' },
    ];
  });

  /** The actualité whose readers are shown. */
  protected readonly readersOf = signal<Actualite | null>(null);

  /** The ticked news, by id. */
  protected readonly selected = signal<Record<string, true>>({});
  protected readonly selectedCount = computed(() => this.rows().filter((r) => this.selected()[r.id]).length);
  protected readonly allChecked = computed(() => this.rows().length > 0 && this.rows().every((r) => this.selected()[r.id]));

  protected toggle(id: string): void {
    const next = { ...this.selected() };
    if (next[id]) delete next[id];
    else next[id] = true;
    this.selected.set(next);
  }

  protected toggleAll(): void {
    this.selected.set(this.allChecked() ? {} : Object.fromEntries(this.rows().map((r) => [r.id, true as const])));
  }

  protected readonly rows = computed(() => {
    const q = norm(this.q().trim());
    return (this.items() ?? []).filter(
      (n) =>
        (this.stateF() === 'all' || n.state === this.stateF()) &&
        (this.notifF() === 'all' || (this.notifF() === 'yes') === !!n.notifiedAt) &&
        (!q || norm(n.title + ' ' + n.authorName + ' ' + n.targets.map((t) => t.label).join(' ')).includes(q)),
    );
  });

  protected readonly listTitle = computed(() =>
    this.stateF() === 'all' ? 'Toutes les actualités' : this.kpis().find((k) => k.id === this.stateF())?.label ?? '',
  );
  protected readonly anyFilter = computed(() => !!this.q() || this.stateF() !== 'all' || this.notifF() !== 'all');

  constructor() {
    this.load();
  }

  protected pickKpi(id: NewsState): void {
    this.stateF.set(this.stateF() === id ? 'all' : id);
  }

  protected clear(): void {
    this.q.set('');
    this.stateF.set('all');
    this.notifF.set('all');
  }

  protected period(n: Actualite): string {
    return n.startDate && n.endDate ? `${shortDay(n.startDate)} → ${shortDay(n.endDate)}` : 'À choisir';
  }

  protected progress(n: Actualite): { pct: number; text: string } {
    return periodProgress(n, this.today);
  }

  protected reach(n: Actualite): string {
    return plural(n.reach, 'personne', 'personnes');
  }

  protected notifLabel(n: Actualite): string {
    return n.notifiedAt ? 'Notifiée' : 'Pas encore notifiée';
  }

  protected notifHint(n: Actualite): string {
    if (n.notifiedAt) {
      return 'Le ' + shortDay(n.notifiedAt.slice(0, 10));
    }
    if (!n.notifyRecipients) {
      return 'Notification désactivée';
    }
    return n.state === 'SCHEDULED' ? 'À la mise en ligne' : n.state === 'DRAFT' ? 'À la publication' : 'Pas envoyée';
  }

  protected canNotify(n: Actualite): boolean {
    return n.state === 'LIVE' && !n.notifiedAt;
  }

  protected notify(n: Actualite): void {
    this.api.post<Actualite>(`/me/actualites/${n.id}/notify`, {}).subscribe({
      next: (updated) => {
        this.items.update((list) => (list ?? []).map((x) => (x.id === updated.id ? updated : x)));
        this.toast.set(`Les destinataires de « ${n.title} » ont été notifiés.`);
      },
      error: (e) => this.toast.set(errorMessage(e)),
    });
  }

  private load(): void {
    this.api.get<Actualite[]>('/communication/news').subscribe({
      next: (list) => this.items.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
