import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, Establishment, SessionService, errorMessage } from '@edu/core';
import { IconComponent } from '@edu/ui';
import { AdminHeadComponent } from '../../shared/admin-head.component';
import { RecordActions } from '../../shared/record-actions.service';

/** Établissement: the name, contacts and logo shown in the top bar of every portal. */
@Component({
  selector: 'edu-establishment-page',
  imports: [AdminHeadComponent, FormsModule, IconComponent],
  templateUrl: './establishment.page.html',
})
export class EstablishmentPage {
  private readonly api = inject(ApiService);
  private readonly act = inject(RecordActions);
  protected readonly session = inject(SessionService);

  protected readonly school = computed(() => this.session.establishment());
  protected readonly canWrite = this.session.can('Establishment', 'WRITE');
  protected readonly saving = signal(false);
  protected form = this.formOf(this.session.establishment());

  protected save(): void {
    const f = this.form;
    const body = {
      name: f.name.trim(),
      legalName: f.legalName || null,
      email: f.email || null,
      phone: f.phone || null,
      website: f.website || null,
    };
    this.send(this.api.put<Establishment>('/parametrage/establishment', body), 'Établissement enregistré.');
  }

  protected upload(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    const data = new FormData();
    data.append('file', file);
    this.send(this.api.postForm<Establishment>('/parametrage/establishment/logo', data), 'Logo enregistré.');
  }

  protected removeLogo(): void {
    this.send(this.api.delete<Establishment>('/parametrage/establishment/logo'), 'Logo retiré.');
  }

  private send(request: ReturnType<ApiService['put']>, message: string): void {
    this.saving.set(true);
    request.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.session.setEstablishment(saved as Establishment);
        this.act.say(message);
      },
      error: (e) => {
        this.saving.set(false);
        this.act.say(errorMessage(e), true);
      },
    });
  }

  private formOf(e: Establishment | null) {
    return {
      name: e?.name.fr ?? '',
      legalName: e?.legalName ?? '',
      email: e?.email ?? '',
      phone: e?.phone ?? '',
      website: e?.website ?? '',
    };
  }
}
