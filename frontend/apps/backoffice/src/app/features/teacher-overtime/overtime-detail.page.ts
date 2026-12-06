import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService, Overtime, OvertimeBalance, errorMessage } from '@edu/core';
import { IconComponent, toastSignal } from '@edu/ui';
import { balanceTone, initials } from './overtime.model';

/**
 * Affichage heures supplémentaires of a teacher: on the left who he is and the year's totals; on the right each
 * semester (hours done against due, by day and in the evening, the price, the amount) and his PFE students. Arrows
 * move to the previous or next teacher.
 */
@Component({
  selector: 'edu-overtime-detail-page',
  imports: [DecimalPipe, RouterLink, IconComponent],
  templateUrl: './overtime-detail.page.html',
})
export class OvertimeDetailPage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  protected readonly teacherId = signal('');
  protected readonly overtime = signal<Overtime | null>(null);
  private readonly teachers = signal<Overtime[]>([]);
  protected readonly error = toastSignal('error');
  protected readonly tone = balanceTone;
  protected readonly initials = initials;

  protected readonly position = computed(() => this.teachers().findIndex((t) => t.teacherId === this.teacherId()));
  protected readonly count = computed(() => this.teachers().length);

  constructor() {
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.teacherId.set(params.get('teacherId') ?? '');
        this.load();
      });
    this.api.get<Overtime[]>('/finances/overtime').subscribe({ next: (list) => this.teachers.set(list) });
  }

  protected step(by: number): void {
    const next = this.teachers()[this.position() + by];
    if (next) {
      void this.router.navigate(['/honoraires/heures-sup', next.teacherId]);
    }
  }

  /** The rows of a balance card, in the video's order. */
  protected cells(b: OvertimeBalance, unit: 'h' | 'étudiants'): { label: string; value: string }[] {
    const n = (v: number) => v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return [
      { label: unit === 'h' ? 'Heures supplémentaires' : 'Encadrements supplémentaires', value: n(b.extra) },
      {
        label: unit === 'h' ? 'Tarif horaire' : 'Tarif encadrement',
        value: b.rate === null ? '—' : `${b.rate.toLocaleString('fr-FR', { minimumFractionDigits: 3 })} DT`,
      },
    ];
  }

  private load(): void {
    this.overtime.set(null);
    this.api.get<Overtime>(`/finances/overtime/${this.teacherId()}`).subscribe({
      next: (o) => this.overtime.set(o),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
