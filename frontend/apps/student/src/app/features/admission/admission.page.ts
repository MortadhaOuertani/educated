import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, PRE_REGISTRATION_STATUS_LABELS, errorMessage } from '@edu/core';
import { IconComponent } from '@edu/ui';

interface AdmissionDocument {
  id: string;
  label: string;
  fileName: string | null;
  sizeBytes: number | null;
  uploadedAt: string;
}

interface Admission {
  fileNumber: number | null;
  status: string | null;
  enrollmentStatus: string | null;
  canUpload: boolean;
  labels: string[];
  documents: AdmissionDocument[];
}

/** Mon dossier d'admission: after the acceptance, the student adds the pieces of the file and sees where it stands. */
@Component({
  selector: 'edu-admission-page',
  imports: [DatePipe, FormsModule, IconComponent],
  templateUrl: './admission.page.html',
})
export class AdmissionPage {
  private readonly api = inject(ApiService);
  protected readonly statusLabel = PRE_REGISTRATION_STATUS_LABELS;
  protected readonly admission = signal<Admission | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly sending = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected label = '';
  private file: File | null = null;

  constructor() {
    this.api.get<Admission>('/student/admission').subscribe({
      next: (a) => this.admission.set(a),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected pick(event: Event): void {
    this.file = (event.target as HTMLInputElement).files?.[0] ?? null;
  }

  protected send(form: HTMLFormElement): void {
    if (!this.label || !this.file) {
      this.error.set('Choisissez le type de pièce et le fichier.');
      return;
    }
    if (this.file.size > 5 * 1024 * 1024) {
      this.error.set('Le fichier dépasse 5 Mo.');
      return;
    }
    const data = new FormData();
    data.append('label', this.label);
    data.append('file', this.file);
    this.sending.set(true);
    this.error.set(null);
    this.api.postForm<Admission>('/student/admission/documents', data).subscribe({
      next: (a) => {
        this.sending.set(false);
        this.admission.set(a);
        this.notice.set('Pièce ajoutée à votre dossier.');
        this.label = '';
        this.file = null;
        form.reset();
      },
      error: (e) => {
        this.sending.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  protected remove(doc: AdmissionDocument): void {
    this.api.delete<Admission>(`/student/admission/documents/${doc.id}`).subscribe({
      next: (a) => {
        this.admission.set(a);
        this.notice.set('Pièce retirée.');
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected size(bytes: number | null): string {
    if (!bytes) {
      return '';
    }
    return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} Mo` : `${Math.ceil(bytes / 1024)} Ko`;
  }
}
