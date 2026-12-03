import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, SessionService, errorMessage } from '@edu/core';
import { ConfirmService, ModalComponent } from '@edu/ui';
import { AX_ICON } from '../../shared/ax-list';

interface Step {
  position?: number;
  percent: number | null;
  dueMonth: number | null;
  dueDay: number | null;
  afterGraduation: boolean;
  monthsAfterGraduation: number | null;
}

interface PaymentMode {
  id: string;
  recordNumber: number;
  code: string;
  label: string;
  description: string | null;
  active: boolean;
  percentThisYear: number;
  steps: Step[];
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/**
 * Modes de paiement (Finances): how a student's fees are split, chosen when a pre-registration is accepted. Each
 * installment is a share of the fees due on a day of the academic year, or some months after the diploma.
 */
@Component({
  selector: 'edu-payment-modes-page',
  imports: [FormsModule, ModalComponent],
  templateUrl: './payment-modes.page.html',
})
export class PaymentModesPage {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  protected readonly session = inject(SessionService);
  protected readonly icon = AX_ICON;
  protected readonly months = MONTHS;

  protected readonly modes = signal<PaymentMode[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly editing = signal<PaymentMode | 'new' | null>(null);
  protected code = '';
  protected label = '';
  protected description = '';
  protected readonly steps = signal<Step[]>([]);
  protected readonly formError = signal<string | null>(null);
  protected readonly stepTotal = computed(() =>
    Math.round(this.steps().reduce((t, s) => t + (Number(s.percent) || 0), 0) * 100) / 100,
  );

  constructor() {
    this.load();
  }

  private load(): void {
    this.api.get<PaymentMode[]>('/finances/payment-modes').subscribe({
      next: (m) => this.modes.set(m),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected when(s: Step): string {
    if (s.afterGraduation) {
      return s.monthsAfterGraduation ? `${s.monthsAfterGraduation} mois après le diplôme` : 'Au diplôme';
    }
    return `${s.dueDay} ${MONTHS[(s.dueMonth ?? 1) - 1]}`;
  }

  protected startEdit(mode?: PaymentMode): void {
    this.code = mode?.code ?? '';
    this.label = mode?.label ?? '';
    this.description = mode?.description ?? '';
    this.steps.set(
      mode?.steps.map((s) => ({ ...s })) ?? [
        { percent: 100, dueMonth: 10, dueDay: 15, afterGraduation: false, monthsAfterGraduation: null },
      ],
    );
    this.formError.set(null);
    this.editing.set(mode ?? 'new');
  }

  protected addStep(): void {
    const left = Math.max(0, 100 - this.stepTotal());
    this.steps.update((list) => [
      ...list,
      { percent: left || null, dueMonth: 2, dueDay: 15, afterGraduation: false, monthsAfterGraduation: null },
    ]);
  }

  protected removeStep(index: number): void {
    this.steps.update((list) => list.filter((_, i) => i !== index));
  }

  protected setStep(index: number, change: Partial<Step>): void {
    this.steps.update((list) => list.map((s, i) => (i === index ? { ...s, ...change } : s)));
  }

  protected save(): void {
    if (this.stepTotal() !== 100) {
      this.formError.set(`Le total des tranches doit faire 100 % (actuellement ${this.stepTotal()} %).`);
      return;
    }
    const body = {
      code: this.code,
      label: this.label,
      description: this.description,
      steps: this.steps().map((s) => ({
        percent: Number(s.percent),
        dueMonth: s.afterGraduation ? null : Number(s.dueMonth),
        dueDay: s.afterGraduation ? null : Number(s.dueDay),
        afterGraduation: s.afterGraduation,
        monthsAfterGraduation: s.afterGraduation ? Number(s.monthsAfterGraduation ?? 0) : null,
      })),
    };
    const editing = this.editing();
    const call =
      editing && editing !== 'new'
        ? this.api.put(`/finances/payment-modes/${editing.id}`, body)
        : this.api.post('/finances/payment-modes', body);
    call.subscribe({
      next: () => {
        this.editing.set(null);
        this.notice.set('Mode de paiement enregistré.');
        this.load();
      },
      error: (e) => this.formError.set(errorMessage(e)),
    });
  }

  protected toggleActive(mode: PaymentMode): void {
    this.api.put(`/states/PaymentMode/${mode.id}`, { action: mode.active ? 'DEACTIVATE' : 'ACTIVATE' }).subscribe({
      next: () => {
        this.notice.set(mode.active ? `${mode.code} désactivé : il n’est plus proposé.` : `${mode.code} activé.`);
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected async remove(mode: PaymentMode): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Supprimer ${mode.code}`,
      message: `Le mode « ${mode.label} » ne sera plus proposé. Les frais déjà découpés avec lui ne changent pas.`,
      confirmLabel: 'Supprimer',
      danger: true,
    });
    if (!ok) {
      return;
    }
    this.api.delete(`/archive/PaymentMode/${mode.id}`).subscribe({
      next: () => {
        this.notice.set(`${mode.code} supprimé.`);
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected editTitle(): string {
    const e = this.editing();
    return e && e !== 'new' ? `Modifier ${e.code}` : 'Nouveau mode de paiement';
  }
}
