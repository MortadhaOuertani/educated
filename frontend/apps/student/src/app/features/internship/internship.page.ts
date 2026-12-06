import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, INTERNSHIP_STATUS, errorMessage } from '@edu/core';
import { ComboboxComponent, IconComponent } from '@edu/ui';
import { Internship, Options, documentsToUpload, internshipStep, stepsOf, weeksBetween } from './internship.model';

/** The declaration form (a new request, or the one being changed). */
function emptyForm() {
  return {
    natureId: '',
    companyId: '',
    newCompany: '',
    title: '',
    objectives: '',
    startDate: '',
    endDate: '',
    academicSupervisorId: '',
    supervisor: { firstName: '', lastName: '', position: '', email: '', phone: '' },
  };
}

/**
 * Mon stage. During a request session of their niveau the student declares their internship: its kind, the
 * company (chosen, or a new one), the company supervisor, the academic supervisor (required for a PFE), the subject
 * and the dates (at least the kind's minimum). They can change it while it waits for approval. For a PFE they then
 * ask their academic supervisor for the authorization, upload the report and request a defense.
 */
@Component({
  selector: 'edu-internship-page',
  imports: [DatePipe, FormsModule, IconComponent, ComboboxComponent],
  templateUrl: './internship.page.html',
})
export class InternshipPage {
  private readonly api = inject(ApiService);

  protected readonly statuses = INTERNSHIP_STATUS;
  protected readonly stepsOf = stepsOf;
  protected readonly stepOf = internshipStep;
  protected readonly internships = signal<Internship[]>([]);
  protected readonly options = signal<Options | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly saving = signal(false);

  /** The request being changed; null for a new one. */
  protected readonly editing = signal<Internship | null>(null);
  protected form = emptyForm();
  protected sessionId = '';

  /** The kinds the student may declare now (one per open session), with their minimum duration. */
  protected readonly openKinds = computed(() => {
    const o = this.options();
    if (!o) {
      return [];
    }
    return o.openCampaigns
      .map((c) => ({ campaign: c, nature: o.natures.find((n) => n.id === c.natureId) }))
      .filter((k) => !!k.nature);
  });

  constructor() {
    this.loadOptions();
    this.load();
  }

  protected nature(id: string) {
    return this.options()?.natures.find((n) => n.id === id) ?? null;
  }

  /** The minimum duration of the chosen kind, and whether the dates reach it. */
  protected durationHint(): { min: number | null; weeks: number; ok: boolean } {
    const min = this.nature(this.form.natureId)?.minWeeks ?? null;
    const weeks = weeksBetween(this.form.startDate, this.form.endDate);
    return { min, weeks, ok: !min || !this.form.startDate || !this.form.endDate || weeks >= min };
  }

  protected needsSupervisor(): boolean {
    return !!this.nature(this.form.natureId)?.requiresDefense;
  }

  protected canSubmit(): boolean {
    const f = this.form;
    return (
      !!f.natureId &&
      !!f.title.trim() &&
      !!f.startDate &&
      !!f.endDate &&
      (!!f.companyId || !!f.newCompany.trim()) &&
      (!this.needsSupervisor() || !!f.academicSupervisorId) &&
      this.durationHint().ok &&
      !this.saving()
    );
  }

  /** The report and/or certificate the internship's kind asks for, and which ones are uploaded. */
  protected documentsOf(internship: Internship) {
    return documentsToUpload(this.nature(internship.natureId), internship.documents);
  }

  /** Documents can be uploaded until the internship is refused or validated. */
  protected canUpload(internship: Internship): boolean {
    return internship.status !== 'REFUSED' && internship.status !== 'VALIDATED';
  }

  protected edit(i: Internship): void {
    this.editing.set(i);
    this.form = {
      natureId: i.natureId,
      companyId: i.companyId,
      newCompany: '',
      title: i.title,
      objectives: i.objectives ?? '',
      startDate: i.startDate,
      endDate: i.endDate,
      academicSupervisorId: i.academicSupervisorId ?? '',
      supervisor: {
        firstName: i.supervisor?.firstName ?? '',
        lastName: i.supervisor?.lastName ?? '',
        position: i.supervisor?.position ?? '',
        email: i.supervisor?.email ?? '',
        phone: i.supervisor?.phone ?? '',
      },
    };
    this.formError.set(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected cancelEdit(): void {
    this.editing.set(null);
    this.form = emptyForm();
  }

  protected save(): void {
    const f = this.form;
    const body = {
      natureId: f.natureId,
      companyId: f.companyId || null,
      newCompany: f.companyId ? null : { name: f.newCompany.trim() },
      supervisor: f.supervisor.lastName.trim() ? f.supervisor : null,
      title: f.title.trim(),
      objectives: f.objectives.trim() || null,
      startDate: f.startDate,
      endDate: f.endDate,
      academicSupervisorId: f.academicSupervisorId || null,
    };
    const editing = this.editing();
    const request = editing
      ? this.api.put<Internship>(`/student/internships/${editing.id}`, body)
      : this.api.post<Internship>('/student/internships', body);
    this.saving.set(true);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.formError.set(null);
        this.notice.set(editing ? 'Demande modifiée.' : 'Demande envoyée : elle sera étudiée après la clôture de la session.');
        this.cancelEdit();
        this.load();
        this.loadOptions();
      },
      error: (e) => {
        this.saving.set(false);
        this.formError.set(errorMessage(e));
      },
    });
  }

  protected askAuthorization(i: Internship): void {
    this.post(`/student/internships/${i.id}/authorization-request`, {}, 'Demande envoyée à votre encadrant académique.');
  }

  protected upload(internship: Internship, type: 'REPORT' | 'CERTIFICATE', event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    const form = new FormData();
    form.append('documentType', type);
    form.append('file', file);
    input.value = '';
    this.api.postForm(`/student/internships/${internship.id}/documents`, form).subscribe({
      next: () => {
        this.error.set(null);
        this.notice.set(type === 'REPORT' ? 'Rapport déposé.' : 'Attestation déposée.');
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected requestDefense(internship: Internship): void {
    this.post(`/student/internships/${internship.id}/defense-request`, { defenseSessionId: this.sessionId }, 'Soutenance demandée.');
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

  private loadOptions(): void {
    this.api.get<Options>('/student/internship-options').subscribe({
      next: (options) => {
        this.options.set(options);
        if (!this.form.natureId && options.openCampaigns.length === 1) {
          this.form.natureId = options.openCampaigns[0].natureId;
        }
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private load(): void {
    this.api.get<Internship[]>('/student/internships').subscribe({
      next: (list) => this.internships.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
