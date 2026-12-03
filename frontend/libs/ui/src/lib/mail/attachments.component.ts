import { Component, inject, input, model, signal } from '@angular/core';
import { ApiService, errorMessage } from '@edu/core';
import { IconComponent } from '../icon/icon.component';
import { FileView, fileInfo, fileTone, sizeText } from './mail.model';

/**
 * Files joined to a message or an actualité: one button per kind (image, video, other file), each upload listed with
 * its type, size and a button to take it off. Uploaded at once (POST /me/mail/files); the list holds their ids.
 */
@Component({
  selector: 'edu-attachments',
  imports: [IconComponent],
  templateUrl: './attachments.component.html',
})
export class AttachmentsComponent {
  private readonly api = inject(ApiService);

  readonly files = model<FileView[]>([]);
  /** One file at most (an actualité's attachment). */
  readonly single = input(false);
  /** Which buttons: all three, or only "file". */
  readonly kinds = input<('image' | 'video' | 'file')[]>(['image', 'video', 'file']);

  protected readonly uploading = signal(0);
  protected readonly error = signal<string | null>(null);
  protected readonly tone = fileTone;

  protected readonly accept = {
    image: 'image/jpeg,image/png,image/webp',
    video: 'video/mp4,video/quicktime,video/webm',
    file: '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip',
  };
  protected readonly labels = { image: 'Image', video: 'Vidéo', file: 'Fichier' };
  protected readonly icons = { image: 'image', video: 'video', file: 'paperclip' } as const;

  protected tag(f: FileView): string {
    return fileInfo(f).tag;
  }

  protected meta(f: FileView): string {
    return fileInfo(f).label + ' · ' + sizeText(f.size);
  }

  protected pick(event: Event): void {
    const input = event.target as HTMLInputElement;
    const chosen = Array.from(input.files ?? []);
    input.value = '';
    this.error.set(null);
    for (const file of this.single() ? chosen.slice(0, 1) : chosen) {
      const form = new FormData();
      form.append('file', file);
      this.uploading.update((n) => n + 1);
      this.api.postForm<FileView>('/me/mail/files', form).subscribe({
        next: (view) => {
          this.uploading.update((n) => n - 1);
          this.files.update((list) => (this.single() ? [view] : [...list, view]));
        },
        error: (e) => {
          this.uploading.update((n) => n - 1);
          this.error.set(file.name + ' : ' + errorMessage(e));
        },
      });
    }
  }

  protected remove(f: FileView): void {
    this.files.update((list) => list.filter((x) => x.id !== f.id));
  }
}
