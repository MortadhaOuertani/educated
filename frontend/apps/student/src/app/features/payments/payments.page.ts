import { DatePipe, DecimalPipe } from '@angular/common';
import { TilesComponent } from '@edu/ui';
import { Component, inject, signal } from '@angular/core';
import { ApiService, FeatureToggle, errorMessage } from '@edu/core';
import { Account, INSTALLMENT_STATUS, installmentTiles, PAYMENT_METHOD } from './payments.model';

/** The Paiements section can be switched off by the establishment; when on, it shows fees and receipts. */
@Component({
  selector: 'edu-payments-page',
  imports: [DatePipe, DecimalPipe, TilesComponent],
  templateUrl: './payments.page.html',
})
export class PaymentsPage {
  protected readonly tilesOf = installmentTiles;
  protected readonly methods = PAYMENT_METHOD;
  private readonly api = inject(ApiService);

  protected readonly statuses = INSTALLMENT_STATUS;
  protected readonly disabledMessage = signal<string | null>(null);
  protected readonly account = signal<Account | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.api.get<FeatureToggle[]>('/parametrage/feature-toggles', { portal: 'STUDENT' }).subscribe({
      next: (toggles) => {
        const payments = toggles.find((t) => t.featureKey === 'student.payments');
        if (payments && !payments.enabled) {
          this.disabledMessage.set(payments.disabledMessage ?? 'Cette rubrique est désactivée.');
        } else {
          this.loadAccount();
        }
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadAccount(): void {
    this.api.get<Account>('/student/payments').subscribe({
      next: (account) => this.account.set(account),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
