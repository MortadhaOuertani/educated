import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Component, inject, signal } from '@angular/core';
import { Address, ApiService, PersonInfo, UNITEK_CONFIG, STUDENT_STATUS, StudentProfile, errorMessage } from '@edu/core';
import { ConfirmService, IconComponent, ThemeService, initialsOf } from '@edu/ui';
import { PhotoService } from '../../shared/photo.service';

/** The photo kinds and size the server accepts (JPG, PNG, WebP, 2 MB). */
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_MAX = 2 * 1024 * 1024;

/** Why a chosen file cannot be the photo, or null when it can. */
export function photoProblem(file: Pick<File, 'type' | 'size'>): string | null {
  if (!PHOTO_TYPES.includes(file.type)) {
    return 'Choisissez une image JPG, PNG ou WebP.';
  }
  return file.size > PHOTO_MAX ? 'L’image dépasse 2 Mo : choisissez-en une plus légère.' : null;
}

/** The details the student can change; the email (sign-in) and the photo are kept apart. */
export type ProfileForm = Omit<PersonInfo, 'email' | 'photoFileId' | 'address'> & { address: Address };

const NO_ADDRESS: Address = { line1: null, line2: null, city: null, postalCode: null, governorate: null, country: null };

/** The editable copy of a person's details, every field present so the inputs can bind to it. */
export function profileForm(p: PersonInfo): ProfileForm {
  return {
    firstName: p.firstName ?? '',
    lastName: p.lastName ?? '',
    firstNameAr: p.firstNameAr ?? '',
    lastNameAr: p.lastNameAr ?? '',
    gender: p.gender ?? null,
    birthDate: p.birthDate ?? null,
    birthPlace: p.birthPlace ?? '',
    nationality: p.nationality ?? '',
    nationalIdNumber: p.nationalIdNumber ?? '',
    passportNumber: p.passportNumber ?? '',
    phone: p.phone ?? '',
    mobile: p.mobile ?? '',
    address: { ...NO_ADDRESS, ...(p.address ?? {}) },
  };
}

/** My profile: the photo, the details (editable), the appearance and the sign-in account. */
@Component({
  selector: 'edu-profile-page',
  imports: [DatePipe, FormsModule, IconComponent],
  templateUrl: './profile.page.html',
})
export class ProfilePage {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  protected readonly photo = inject(PhotoService);
  protected readonly theme = inject(ThemeService);
  protected readonly statuses = STUDENT_STATUS;
  protected readonly initials = initialsOf;
  protected readonly accountUrl = inject(UNITEK_CONFIG).issuer + '/account';
  protected readonly profile = signal<StudentProfile | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly uploading = signal(false);
  protected readonly saving = signal(false);
  /** The details being edited; null while reading. */
  protected form: ProfileForm | null = null;

  constructor() {
    this.api.get<StudentProfile>('/student/profile').subscribe({
      next: (profile) => this.profile.set(profile),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected edit(p: StudentProfile): void {
    this.form = profileForm(p.student.person);
    this.notice.set(null);
    this.error.set(null);
  }

  protected save(): void {
    if (!this.form) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.api.put<StudentProfile>('/student/profile', this.form).subscribe({
      next: (profile) => {
        this.saving.set(false);
        this.profile.set(profile);
        this.form = null;
        this.notice.set('Vos informations sont enregistrées.');
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  protected pickPhoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    const problem = photoProblem(file);
    if (problem) {
      this.error.set(problem);
      return;
    }
    const form = new FormData();
    form.append('photo', file);
    this.uploading.set(true);
    this.error.set(null);
    this.api.put<{ url: string | null }>('/student/profile/photo', form).subscribe({
      next: (p) => {
        this.uploading.set(false);
        this.photo.set(p.url);
        this.notice.set('Photo de profil mise à jour.');
      },
      error: (e) => {
        this.uploading.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  protected async removePhoto(): Promise<void> {
    const ok = await this.confirm.ask({ title: 'Retirer la photo', message: 'Vos initiales s’afficheront à la place.', confirmLabel: 'Retirer' });
    if (!ok) {
      return;
    }
    this.api.delete('/student/profile/photo').subscribe({
      next: () => {
        this.photo.set(null);
        this.notice.set('Photo retirée.');
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
