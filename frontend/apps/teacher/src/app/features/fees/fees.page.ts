import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  ApiService,
  FEE_KIND,
  FEE_STATUS,
  FeeLine,
  FeeSheet,
  LiveService,
  errorMessage,
  feeTotal,
  feeUnit,
  linesByKind,
  paidPeriod,
} from '@edu/core';
import { MyFees, TeacherPeriod, payRule, sheetToCheck } from './fees.model';

/**
 * Mes honoraires: what the teacher is paid for this semester, as it happens; at the end of the semester he checks
 * his sheet: he confirms it, or flags the wrong lines with a comment. It is paid only once he has confirmed.
 */
@Component({
  selector: 'edu-fees-page',
  imports: [DatePipe, DecimalPipe, FormsModule],
  templateUrl: './fees.page.html',
})
export class FeesPage {
  private readonly api = inject(ApiService);

  protected readonly kinds = FEE_KIND;
  protected readonly statuses = FEE_STATUS;
  protected readonly linesByKind = linesByKind;
  protected readonly unit = feeUnit;

  protected readonly periods = signal<TeacherPeriod[]>([]);
  protected readonly periodId = signal<string | null>(null);
  protected readonly fees = signal<MyFees | null>(null);
  protected readonly permanent = signal<boolean | null>(null);
  /** The lines the teacher flags as wrong, with his comment, by line id. */
  protected readonly flagged = signal<Record<string, string>>({});
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly period = computed(() => this.periods().find((p) => p.id === this.periodId()) ?? null);
  protected readonly work = computed(() => this.fees()?.work ?? []);
  protected readonly workTotal = computed(() => feeTotal(this.work()));
  protected readonly workHours = computed(() =>
    this.work()
      .filter((l) => this.kinds[l.kind].unit === 'h')
      .reduce((sum, l) => sum + l.quantity, 0),
  );
  protected readonly toCheck = computed(() => {
    const id = this.periodId();
    return id ? sheetToCheck(this.fees()?.sheets ?? [], id) : null;
  });
  /** The semester's sheets already answered (confirmed, claimed, paid), newest first. */
  protected readonly answered = computed(() =>
    (this.fees()?.sheets ?? []).filter((s) => s.academicPeriodId === this.periodId() && s.status !== 'PENDING'),
  );
  protected readonly flaggedCount = computed(() => Object.keys(this.flagged()).length);
  protected readonly flagsComplete = computed(() => Object.values(this.flagged()).every((c) => c.trim().length > 0));
  protected readonly rule = computed(() => {
    const permanent = this.permanent();
    return permanent === null ? null : payRule(permanent);
  });

  constructor() {
    this.api.get<TeacherPeriod[]>('/teacher/periods').subscribe({
      next: (periods) => {
        // Each semester with the months it pays: September to February, March to August.
        const sorted = [...periods].sort((a, b) => a.orderIndex - b.orderIndex).map(paidPeriod);
        this.periods.set(sorted);
        const today = new Date().toISOString().slice(0, 10);
        const running = sorted.find((p) => p.startDate <= today && today <= p.endDate);
        const started = sorted.filter((p) => p.startDate <= today);
        this.choose((running ?? started[started.length - 1] ?? sorted[0])?.id ?? null);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<{ employmentType: string }>('/teacher/profile').subscribe({
      next: (profile) => this.permanent.set(profile.employmentType === 'PERMANENT'),
    });
    // A new sheet to check arrives as a notification.
    inject(LiveService)
      .notifications.pipe(takeUntilDestroyed())
      .subscribe((n) => {
        if (n.targetType === 'TeacherPayment') {
          this.load();
        }
      });
  }

  protected choose(id: string | null): void {
    this.periodId.set(id);
    this.flagged.set({});
    this.load();
  }

  protected isFlagged(line: FeeLine): boolean {
    return !!line.id && line.id in this.flagged();
  }

  protected toggle(line: FeeLine): void {
    if (!line.id) {
      return;
    }
    const next = { ...this.flagged() };
    if (line.id in next) {
      delete next[line.id];
    } else {
      next[line.id] = '';
    }
    this.flagged.set(next);
  }

  protected comment(line: FeeLine, text: string): void {
    if (line.id) {
      this.flagged.set({ ...this.flagged(), [line.id]: text });
    }
  }

  protected commentOf(line: FeeLine): string {
    return line.id ? (this.flagged()[line.id] ?? '') : '';
  }

  /** Tout est correct: the sheet can be paid. */
  protected confirm(sheet: FeeSheet): void {
    this.answer(`/teacher/fees/${sheet.id}/confirm`, {}, 'Merci, votre fiche est confirmée : elle sera payée.');
  }

  /** Sends the flagged lines with their comments: the staff fix them and send a new sheet. */
  protected claim(sheet: FeeSheet): void {
    const lines = Object.entries(this.flagged()).map(([lineId, comment]) => ({ lineId, comment: comment.trim() }));
    this.answer(
      `/teacher/fees/${sheet.id}/claim`,
      { lines },
      "Votre réclamation est envoyée. L'administration corrige et vous renverra une fiche à vérifier.",
    );
  }

  private answer(path: string, body: object, done: string): void {
    this.sending.set(true);
    this.api.post(path, body).subscribe({
      next: () => {
        this.sending.set(false);
        this.error.set(null);
        this.notice.set(done);
        this.flagged.set({});
        this.load();
      },
      error: (e) => {
        this.sending.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  private load(): void {
    const id = this.periodId();
    if (!id) {
      return;
    }
    this.api.get<MyFees>('/teacher/fees', { academicPeriodId: id }).subscribe({
      next: (fees) => this.fees.set(fees),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
