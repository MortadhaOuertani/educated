import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage, INTERNSHIP_STATUS, SessionService, LiveService } from '@edu/core';
import { Internship, InternshipNature, Teacher } from './internships.model';

/**
 * Stages: approve or refuse declared internships, name the supervisor, give the final defense authorization.
 * The kinds of internship (natures) are listed for reference.
 */
@Component({
  selector: 'edu-internships-page',
  imports: [DatePipe, FormsModule],
  templateUrl: './internships.page.html',
})
export class InternshipsPage {
  protected readonly statuses = INTERNSHIP_STATUS;
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

  protected readonly canWrite = this.session.can('Internship', 'WRITE');
  protected readonly natures = signal<InternshipNature[]>([]);
  protected readonly internships = signal<Internship[]>([]);
  protected readonly teachers = signal<Teacher[]>([]);
  protected readonly error = signal<string | null>(null);
  protected status = 'PENDING_APPROVAL';
  protected supervisorId = '';
  protected refusalReason = '';

  constructor() {
    // A new Internship sent while the page is open appears without reloading.
    inject(LiveService)
      .work.pipe(takeUntilDestroyed())
      .subscribe((work) => {
        if (work.kind === 'Internship') {
          this.load();
        }
      });
    this.load();
    if (this.session.can('InternshipNature', 'READ')) {
      this.api.get<InternshipNature[]>('/stages/natures').subscribe({
        next: (list) => this.natures.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
    if (this.canWrite) {
      this.api.get<Teacher[]>('/pedagogie/teachers').subscribe({
        next: (list) => this.teachers.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  protected load(): void {
    this.api.get<Internship[]>('/stages/internships', { status: this.status }).subscribe({
      next: (list) => this.internships.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected approve(internship: Internship): void {
    this.act(`/stages/internships/${internship.id}/approve`, {
      academicSupervisorId: this.supervisorId,
    });
  }

  protected refuse(internship: Internship): void {
    if (!this.refusalReason.trim()) {
      this.error.set('Écrivez le motif de refus avant de refuser.');
      return;
    }
    this.act(`/stages/internships/${internship.id}/refuse`, {
      reason: this.refusalReason.trim(),
    });
  }

  protected authorize(internship: Internship): void {
    this.act(`/stages/internships/${internship.id}/authorize-defense`, {});
  }

  private act(path: string, body: unknown): void {
    this.api.post(path, body).subscribe({
      next: () => {
        this.error.set(null);
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
