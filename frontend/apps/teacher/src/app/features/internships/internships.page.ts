import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage, INTERNSHIP_STATUS, JURY_ROLE, shortTime } from '@edu/core';
import { ConfirmService, IconComponent, ModalComponent } from '@edu/ui';
import { Internship, Jury, supervised, toDecide } from './internships.model';

/**
 * Stages, for a teacher:
 * - Demandes à valider: the requests the internship office handed to them; they approve (and supervise them unless
 *   the student chose someone) or refuse with a reason.
 * - Stages encadrés: the internships they supervise; a PFE student asks them for the authorization to defend.
 * - Mes jurys: the juries they sit on, with the planned defenses.
 */
@Component({
  selector: 'edu-internships-page',
  imports: [DatePipe, FormsModule, IconComponent, ModalComponent],
  templateUrl: './internships.page.html',
})
export class InternshipsPage {
  protected readonly statuses = INTERNSHIP_STATUS;
  protected readonly juryRoles = JURY_ROLE;
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);

  protected readonly time = shortTime;
  protected readonly internships = signal<Internship[]>([]);
  protected readonly juries = signal<Jury[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  private readonly me = signal('');
  protected readonly query = signal('');

  protected readonly pending = computed(() => this.search(toDecide(this.internships(), this.me())));
  protected readonly mine = computed(() => this.search(supervised(this.internships(), this.me())));

  /** The request being refused (pop-up with the reason). */
  protected readonly refusing = signal<Internship | null>(null);
  protected reason = '';

  constructor() {
    this.api.get<{ id: string }>('/teacher/profile').subscribe({
      next: (p) => this.me.set(p.id),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.load();
    this.api.get<Jury[]>('/teacher/juries').subscribe({
      next: (juries) => this.juries.set(juries),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private search(list: Internship[]): Internship[] {
    const words = this.query().toLowerCase().split(/\s+/).filter(Boolean);
    return list.filter((i) => {
      const text = `${i.studentName} ${i.matricule} ${i.title} ${i.companyName} ${i.nature.fr}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }

  protected async approve(i: Internship): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Valider la demande',
      message: `Valider le stage de ${i.studentName} chez ${i.companyName} ? Vous en serez l’encadrant académique si l’étudiant n’en a pas choisi.`,
      confirmLabel: 'Valider',
    });
    if (ok) {
      this.post(`/teacher/internships/${i.id}/approve`, {}, 'Demande validée : l’étudiant est notifié.');
    }
  }

  protected startRefuse(i: Internship): void {
    this.reason = '';
    this.refusing.set(i);
  }

  protected refuse(): void {
    const i = this.refusing();
    if (i && this.reason.trim()) {
      this.refusing.set(null);
      this.post(`/teacher/internships/${i.id}/refuse`, { reason: this.reason.trim() }, 'Demande refusée : l’étudiant voit le motif.');
    }
  }

  protected authorize(i: Internship): void {
    this.post(`/teacher/internships/${i.id}/authorize-defense`, {}, 'Autorisation donnée : l’étudiant peut demander sa soutenance.');
  }

  private post(path: string, body: unknown, done: string): void {
    this.api.post(path, body).subscribe({
      next: () => {
        this.error.set(null);
        this.notice.set(done);
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private load(): void {
    this.api.get<Internship[]>('/teacher/internships').subscribe({
      next: (list) => this.internships.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
