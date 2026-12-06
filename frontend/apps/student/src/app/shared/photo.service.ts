import { Injectable, inject, signal } from '@angular/core';
import { ApiService } from '@edu/core';

/** The student's profile photo (a short-lived link), shared by the top bar and the profile page. */
@Injectable({ providedIn: 'root' })
export class PhotoService {
  private readonly api = inject(ApiService);
  readonly url = signal<string | null>(null);

  load(): void {
    this.api.get<{ url: string | null }>('/student/profile/photo').subscribe({
      next: (p) => this.url.set(p.url),
      error: () => this.url.set(null),
    });
  }

  set(url: string | null): void {
    this.url.set(url);
  }
}
