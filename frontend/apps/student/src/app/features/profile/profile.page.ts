import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ApiService, EDUCATED_CONFIG, STUDENT_STATUS, StudentProfile, errorMessage } from '@edu/core';
import { ThemeService } from '@edu/ui';

/** My profile: student card details and the light or dark appearance. */
@Component({
  selector: 'edu-profile-page',
  imports: [DatePipe],
  templateUrl: './profile.page.html',
})
export class ProfilePage {
  private readonly api = inject(ApiService);
  protected readonly theme = inject(ThemeService);
  protected readonly statuses = STUDENT_STATUS;
  protected readonly accountUrl = inject(EDUCATED_CONFIG).issuer + '/account';
  protected readonly profile = signal<StudentProfile | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.api.get<StudentProfile>('/student/profile').subscribe({
      next: (profile) => this.profile.set(profile),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
