import { DatePipe, DecimalPipe } from '@angular/common';
import { IconComponent } from '@edu/ui';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ApiService, FeatureToggle, errorMessage } from '@edu/core';
import { Account, INSTALLMENT_STATUS, accountSums, PAYMENT_METHOD } from './payments.model';

/**
 * Finances of the student, two pages of one component (route data `view`): « Mes échéances » (what is due and
 * when) and « Historique des paiements » (receipts). The section can be switched off by the establishment.
 */
@Component({
  selector: 'edu-payments-page',
  imports: [DatePipe, DecimalPipe, IconComponent],
  templateUrl: './payments.page.html',
})
export class PaymentsPage {
  protected readonly methods = PAYMENT_METHOD;
  private readonly api = inject(ApiService);

  protected readonly statuses = INSTALLMENT_STATUS;
  protected readonly disabledMessage = signal<string | null>(null);
  protected readonly account = signal<Account | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly view: 'installments' | 'history' = inject(ActivatedRoute).snapshot.data['view'] ?? 'installments';
  protected readonly sums = computed(() => {
    const a = this.account();
    return a ? accountSums(a) : null;
  });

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
