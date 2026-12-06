import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '@edu/core';
import { Actualite, CommTabsComponent, FileView, IconComponent, ModalComponent, NEWS_STATE, addDays, fileInfo, fileTone, isoDay, monthTitle, norm, plural, shortDay, sizeText, stateFor, toastSignal, toHtml } from '@edu/ui';

/**
 * Historique des actualités: the expired ones, by month of their end, never deleted. One opens to read; republishing
 * keeps its content and recipients and asks only for new dates. "?republier={id}" opens that dialog.
 */
@Component({
  selector: 'edu-news-history-page',
  imports: [RouterLink, IconComponent, ModalComponent, CommTabsComponent],
  templateUrl: './news-history.page.html',
})
export class NewsHistoryPage {
  private readonly api = inject(ApiService);

  protected readonly items = signal<Actualite[] | null>(null);
  protected readonly q = signal('');
  protected readonly reading = signal<Actualite | null>(null);
  protected readonly readOpen = signal(false);
  protected readonly repub = signal<Actualite | null>(null);
  protected readonly repOpen = signal(false);
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly notify = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = toastSignal('error');
  protected readonly toast = signal<string | null>(null);
  protected readonly stateLabel = NEWS_STATE;
  protected readonly tone = fileTone;
  protected readonly day = shortDay;
  protected readonly html = toHtml;
  private readonly today = isoDay(new Date());
  private readonly ask = inject(ActivatedRoute).snapshot.queryParamMap.get('republier');

  protected readonly groups = computed(() => {
    const q = norm(this.q().trim());
    const list = (this.items() ?? []).filter((n) => !q || norm(n.title).includes(q));
    const groups: { key: string; title: string; items: Actualite[] }[] = [];
    for (const n of list) {
      const key = (n.endDate ?? '').slice(0, 7);
      let g = groups.find((x) => x.key === key);
      if (!g) {
        g = { key, title: key ? monthTitle(key + '-01') : 'Sans date', items: [] };
        groups.push(g);
      }
      g.items.push(n);
    }
    return groups;
  });

  protected readonly repError = computed(() => {
    if (!this.from() || !this.to()) {
      return 'Choisissez les deux dates.';
    }
    if (this.to() < this.from()) {
      return 'La date de fin est avant la date de début.';
    }
    return this.to() < this.today ? 'La date de fin est déjà passée.' : null;
  });
  protected readonly repState = computed(() => stateFor(this.from(), this.to(), this.today));
  protected readonly repText = computed(() =>
    this.repState() === 'SCHEDULED'
      ? `Visible du ${shortDay(this.from())} au ${shortDay(this.to())}.`
      : `Visible dès maintenant et jusqu’au ${shortDay(this.to())}.`,
  );

  constructor() {
    this.load();
  }

  protected reach(n: Actualite): string {
    return plural(n.reach, 'personne', 'personnes');
  }

  protected audText(n: Actualite): string {
    return n.targets.map((t) => t.label).join(', ');
  }

  protected fileMeta(f: FileView): string {
    return fileInfo(f).label + ' · ' + sizeText(f.size);
  }

  protected tag(f: FileView): string {
    return fileInfo(f).tag;
  }

  protected read(n: Actualite): void {
    this.reading.set(n);
    this.readOpen.set(true);
  }

  protected startRepublish(n: Actualite): void {
    this.readOpen.set(false);
    this.repub.set(n);
    this.from.set(this.today);
    const length = n.startDate && n.endDate ? Math.max(1, (Date.parse(n.endDate) - Date.parse(n.startDate)) / 86_400_000 + 1) : 14;
    this.to.set(addDays(this.today, length - 1));
    this.notify.set(n.notifyRecipients);
    this.repOpen.set(true);
  }

  protected confirm(event: Event): void {
    event.preventDefault();
    const n = this.repub();
    if (!n || this.repError() || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.api
      .post<Actualite>(`/me/actualites/${n.id}/republish`, { startDate: this.from(), endDate: this.to(), notifyRecipients: this.notify() })
      .subscribe({
        next: (copy) => {
          this.busy.set(false);
          this.repOpen.set(false);
          this.toast.set(
            `« ${n.title} » est ${copy.state === 'SCHEDULED' ? 'programmée du ' + shortDay(copy.startDate) : 'en ligne'} jusqu’au ${shortDay(copy.endDate)}.`,
          );
          this.load();
        },
        error: (e) => {
          this.busy.set(false);
          this.error.set(errorMessage(e));
        },
      });
  }

  protected download(f: FileView): void {
    this.api.get<{ url: string }>('/me/news-files/' + f.id).subscribe({
      next: (l) => window.open(l.url, '_blank', 'noopener'),
      error: (e) => this.toast.set(errorMessage(e)),
    });
  }

  private load(): void {
    this.api.get<Actualite[]>('/me/actualites/historique').subscribe({
      next: (list) => {
        this.items.set(list);
        const asked = this.ask && list.find((n) => n.id === this.ask && !n.republishedAsId);
        if (asked && !this.repub()) {
          this.startRepublish(asked);
        }
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
