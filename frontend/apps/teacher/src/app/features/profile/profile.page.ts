import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ApiService, EDUCATED_CONFIG, errorMessage } from '@edu/core';
import { ThemeService } from '@edu/ui';
import { EMPLOYMENT_TYPE, TeacherProfile } from './profile.model';

/** Mon profil: the teacher's record as the establishment keeps it, the appearance and the password link. */
@Component({
  selector: 'edu-profile-page',
  imports: [DatePipe],
  templateUrl: './profile.page.html',
})
export class ProfilePage {
  private readonly api = inject(ApiService);
  protected readonly theme = inject(ThemeService);
  protected readonly accountUrl = inject(EDUCATED_CONFIG).issuer + '/account';
  protected readonly employment = EMPLOYMENT_TYPE;
  protected readonly profile = signal<TeacherProfile | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.api.get<TeacherProfile>('/teacher/profile').subscribe({
      next: (profile) => this.profile.set(profile),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
