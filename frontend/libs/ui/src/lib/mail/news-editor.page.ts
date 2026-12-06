import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '@edu/core';
import { IconComponent } from '../icon/icon.component';
import { AttachmentsComponent } from './attachments.component';
import { CommTabsComponent } from './comm-tabs.component';
import {
  FileView,
  NEWS_STATE,
  Actualite,
  NewsState,
  Picker,
  addDays,
  daysBetween,
  isoDay,
  shortDay,
  stateFor,
  youtubeId,
} from './mail.model';
import { RecipientPickerComponent } from './recipient-picker.component';
import { RichTextComponent, plainText } from './rich-text.component';

/**
 * Nouvelle actualité, for the administration and for teachers (who only see their classes): content, recipients,
 * display period and notification, with a preview of what the apps show. "?id={id}" changes an existing one. The
 * route's data.listPath is where the list of actualités is.
 */
@Component({
  selector: 'edu-news-editor-page',
  imports: [RouterLink, IconComponent, RecipientPickerComponent, AttachmentsComponent, CommTabsComponent, RichTextComponent],
  templateUrl: './news-editor.page.html',
})
export class NewsEditorPage {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);

  protected readonly listPath: string = this.route.snapshot.data['listPath'] ?? '/actualites';
  protected readonly today = isoDay(new Date());
  protected readonly stateLabel = NEWS_STATE;

  protected readonly id = signal<string | null>(null);
  protected readonly picker = signal<Picker | null>(null);
  protected readonly title = signal('');
  protected readonly desc = signal('');
  protected readonly video = signal('');
  protected readonly targets = signal<string[]>([]);
  protected readonly from = signal(this.today);
  protected readonly to = signal(addDays(this.today, 13));
  protected readonly notify = signal(true);
  protected readonly notifText = signal('');
  protected readonly cover = signal<{ id: string; url: string; name: string } | null>(null);
  protected readonly attachment = signal<FileView[]>([]);
  protected readonly wasPublished = signal(false);
  protected readonly busy = signal(false);
  protected readonly uploadingCover = signal(false);
  protected readonly tried = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly done = signal<{ title: string; text: string } | null>(null);

  protected readonly durations = [
    { days: 7, label: '1 semaine' },
    { days: 14, label: '2 semaines' },
    { days: 30, label: '1 mois' },
  ];

  protected readonly ytOk = computed(() => !!youtubeId(this.video()));
  protected readonly ytBad = computed(() => !!this.video().trim() && !this.ytOk());
  protected readonly periodError = computed(() => {
    if (!this.from() || !this.to()) {
      return 'Choisissez les deux dates.';
    }
    if (this.to() < this.from()) {
      return 'La date de fin est avant la date de début.';
    }
    if (this.to() < this.today) {
      return 'La date de fin est déjà passée.';
    }
    return null;
  });
  protected readonly state = computed<NewsState>(() => stateFor(this.from(), this.to(), this.today));
  protected readonly days = computed(() => daysBetween(this.from(), this.to()) + 1);
  protected readonly periodText = computed(() => {
    const from = shortDay(this.from());
    const to = shortDay(this.to());
    return this.state() === 'SCHEDULED'
      ? `Elle apparaîtra dans les applications le ${from} et y restera jusqu’au ${to} inclus.`
      : `Elle est visible dès la publication et jusqu’au ${to} inclus.`;
  });
  protected readonly afterText = computed(
    () =>
      `Le ${shortDay(addDays(this.to(), 1))}, elle disparaît des applications. Elle reste dans l’historique, d’où vous pourrez la republier.`,
  );
  protected readonly notifyNote = computed(() =>
    this.state() === 'SCHEDULED'
      ? `La notification part le ${shortDay(this.from())}, quand elle apparaît. Seules les personnes qui ont installé l’application la reçoivent.`
      : 'Une notification est envoyée dès la publication. Seules les personnes qui ont installé l’application la reçoivent.',
  );
  protected readonly publishLabel = computed(() => {
    if (this.wasPublished()) {
      return 'Enregistrer les changements';
    }
    if (this.state() === 'SCHEDULED') {
      return 'Programmer';
    }
    return this.notify() ? 'Publier et notifier' : 'Publier';
  });
  protected readonly notifPreview = computed(() => {
    const text = this.notifText().trim() || plainText(this.desc());
    return text ? (text.length > 140 ? text.slice(0, 140) + '…' : text) : 'Le texte court affiché sur le téléphone.';
  });

  constructor() {
    this.api.get<Picker>('/me/recipients', { mode: 'news' }).subscribe({
      next: (p) => this.picker.set(p),
      error: (e) => this.error.set(errorMessage(e)),
    });
    const id = this.route.snapshot.queryParamMap.get('id');
    if (id) {
      this.api.get<Actualite>('/me/actualites/' + id).subscribe({
        next: (n) => this.fill(n),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  protected titleError(): string | null {
    return this.tried() && !this.title().trim() ? 'Indiquez le sujet de l’actualité.' : null;
  }

  protected descError(): string | null {
    return this.tried() && !plainText(this.desc()) ? 'Écrivez le texte de l’actualité.' : null;
  }

  protected targetError(): string | null {
    return this.tried() && !this.targets().length ? 'Choisissez au moins un destinataire.' : null;
  }

  protected setDuration(days: number): void {
    this.to.set(addDays(this.from() < this.today ? this.today : this.from(), days - 1));
  }

  protected isDuration(days: number): boolean {
    return this.days() === days;
  }

  protected pickCover(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    const form = new FormData();
    form.append('file', file);
    this.uploadingCover.set(true);
    this.api.postForm<FileView>('/me/mail/files', form).subscribe({
      next: (view) => {
        this.uploadingCover.set(false);
        this.cover.set({ id: view.id, url: URL.createObjectURL(file), name: view.name });
      },
      error: (e) => {
        this.uploadingCover.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  protected save(publish: boolean, event?: Event): void {
    event?.preventDefault();
    if (publish || this.wasPublished()) {
      this.tried.set(true);
      if (this.titleError() || this.descError() || this.targetError() || this.periodError() || this.ytBad()) {
        return;
      }
    } else if (!this.title().trim()) {
      this.tried.set(true);
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const body = {
      title: this.title(),
      body: this.desc(),
      targets: this.targets(),
      startDate: this.from(),
      endDate: this.to(),
      videoUrl: this.video(),
      notificationText: this.notifText(),
      notifyRecipients: this.notify(),
      coverImageFileId: this.cover()?.id ?? null,
      fileIds: this.attachment().map((f) => f.id),
      publish,
    };
    const id = this.id();
    const request = id
      ? this.api.put<Actualite>('/me/actualites/' + id, body)
      : this.api.post<Actualite>('/me/actualites', body);
    request.subscribe({
      next: (n) => {
        this.busy.set(false);
        this.done.set(this.doneText(n, publish));
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  protected reset(): void {
    this.id.set(null);
    this.title.set('');
    this.desc.set('');
    this.video.set('');
    this.targets.set([]);
    this.from.set(this.today);
    this.to.set(addDays(this.today, 13));
    this.notify.set(true);
    this.notifText.set('');
    this.cover.set(null);
    this.attachment.set([]);
    this.wasPublished.set(false);
    this.tried.set(false);
    this.done.set(null);
  }

  private doneText(n: Actualite, publish: boolean): { title: string; text: string } {
    if (!publish && n.state === 'DRAFT') {
      return { title: 'Brouillon enregistré', text: `« ${n.title} » est enregistrée : publiez-la quand elle est prête.` };
    }
    if (n.state === 'SCHEDULED') {
      return {
        title: 'Actualité programmée',
        text: `« ${n.title} » apparaîtra le ${shortDay(n.startDate)} pour ${n.reach} personnes, jusqu’au ${shortDay(n.endDate)}.`,
      };
    }
    return {
      title: this.wasPublished() ? 'Actualité modifiée' : 'Actualité publiée',
      text: `« ${n.title} » est en ligne pour ${n.reach} personnes jusqu’au ${shortDay(n.endDate)}${n.notifiedAt ? ' ; ses destinataires ont été notifiés' : ''}.`,
    };
  }

  private fill(n: Actualite): void {
    this.id.set(n.id);
    this.title.set(n.title);
    this.desc.set(n.body ?? '');
    this.video.set(n.videoUrl ?? '');
    this.targets.set(n.targets.map((t) => t.key));
    if (n.startDate) {
      this.from.set(n.startDate);
    }
    if (n.endDate) {
      this.to.set(n.endDate);
    }
    this.notify.set(n.notifyRecipients);
    this.notifText.set(n.notificationText ?? '');
    this.cover.set(n.coverImageFileId && n.coverUrl ? { id: n.coverImageFileId, url: n.coverUrl, name: 'Image' } : null);
    this.attachment.set(n.attachments);
    this.wasPublished.set(n.status === 'PUBLISHED');
  }
}
