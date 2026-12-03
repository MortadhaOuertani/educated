import { Component, computed, inject, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '@edu/core';
import { IconComponent } from '../icon/icon.component';
import { FileView, Actualite, ROLE_LABEL, Role, addDays, fileInfo, fileTone, isoDay, shortDay, sizeText, youtubeId } from './mail.model';

/**
 * Actualités of a student or a teacher: what the administration and their teachers publish for them, during its
 * display period; one opens to read in full, with its video and attachment. A teacher (data.canWrite) also gets
 * the button to write one for their classes.
 */
@Component({
  selector: 'edu-news-feed-page',
  imports: [RouterLink, IconComponent],
  templateUrl: './news-feed.page.html',
})
export class NewsFeedPage {
  private readonly api = inject(ApiService);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly canWrite = !!inject(ActivatedRoute).snapshot.data['canWrite'];
  protected readonly items = signal<Actualite[] | null>(null);
  protected readonly filter = signal<'all' | Role>('all');
  protected readonly open = signal<Actualite | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly roleLabel = ROLE_LABEL;
  protected readonly tone = fileTone;
  private readonly today = isoDay(new Date());

  protected readonly chips = computed(() => [
    { id: 'all' as const, label: 'Toutes' },
    { id: 'adm' as const, label: 'Administration' },
    { id: 'ens' as const, label: this.canWrite ? 'Enseignants' : 'Mes enseignants' },
  ]);

  protected readonly shown = computed(() =>
    (this.items() ?? []).filter((n) => this.filter() === 'all' || n.authorRole === this.filter()),
  );

  protected readonly video = computed<SafeResourceUrl | null>(() => {
    const id = youtubeId(this.open()?.videoUrl);
    return id ? this.sanitizer.bypassSecurityTrustResourceUrl('https://www.youtube-nocookie.com/embed/' + id) : null;
  });

  constructor() {
    this.api.get<Actualite[]>('/me/news').subscribe({
      next: (list) => this.items.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected isNew(n: Actualite): boolean {
    return !!n.startDate && n.startDate >= addDays(this.today, -3);
  }

  protected until(n: Actualite): string {
    return n.endDate === this.today ? 'Dernier jour aujourd’hui' : 'Jusqu’au ' + shortDay(n.endDate);
  }

  protected published(n: Actualite): string {
    return shortDay(n.startDate ?? n.publishedAt);
  }

  protected snippet(n: Actualite): string {
    const text = (n.body ?? '').replace(/\s+/g, ' ').trim();
    return text.length > 150 ? text.slice(0, 150) + '…' : text;
  }

  protected fileMeta(f: FileView): string {
    return fileInfo(f).label + ' · ' + sizeText(f.size);
  }

  protected tag(f: FileView): string {
    return fileInfo(f).tag;
  }

  protected read(n: Actualite): void {
    this.open.set(n);
    window.scrollTo({ top: 0 });
  }

  protected download(f: FileView): void {
    this.api.get<{ url: string }>('/me/news-files/' + f.id).subscribe({
      next: (l) => window.open(l.url, '_blank', 'noopener'),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
