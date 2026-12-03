import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ApiService,
  BAC_SECTIONS,
  ID_DOCUMENT_LABELS,
  MARITAL_STATUS_LABELS,
  NATIONALITIES,
  PHONE_CODES,
  STUDY_RHYTHM_LABELS,
  TUNISIAN_INSTITUTIONS,
  TUNISIA_GOVERNORATES,
  countryNames,
  errorMessage,
} from '@edu/core';
import { ComboOption, ComboboxComponent, IconComponent } from '@edu/ui';

interface LevelOption {
  id: string;
  name: string;
  rhythm: string | null;
}

interface RegistrationForm {
  establishmentName: string;
  academicYear: string | null;
  open: boolean;
  levels: LevelOption[];
}

/** What the candidate types; sent as the backend's ApplicationRequest. */
interface Application {
  studyLevelId: string;
  studyRhythm: string;
  firstName: string;
  lastName: string;
  gender: string;
  birthDate: string;
  birthPlace: string;
  maritalStatus: string;
  nationality: string;
  phoneCode: string;
  phone: string;
  email: string;
  idDocumentType: string;
  idDocumentNumber: string;
  country: string;
  governorate: string;
  city: string;
  addressLine: string;
  baccalaureateCountry: string;
  baccalaureateYear: string;
  baccalaureateSection: string;
  lastStudyCountry: string;
  lastStudyInstitution: string;
  lastStudyDiploma: string;
  lastStudySpecialty: string;
  lastStudyLevel: string;
  lastStudyYear: string;
  consent: boolean;
  website: string;
}

type Field = keyof Application;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const toOptions = (values: string[]): ComboOption[] => values.map((v) => ({ value: v, label: v }));

/**
 * Préinscription en ligne (public, no sign-in): the candidate fills the form; the staff then accepts or refuses it.
 * Errors show when a field is left (or on sending), and clear as soon as the field is right.
 */
@Component({
  selector: 'edu-registration-page',
  imports: [FormsModule, ComboboxComponent, IconComponent],
  templateUrl: './registration.page.html',
  styleUrl: './registration.page.scss',
})
export class RegistrationPage {
  private readonly api = inject(ApiService);

  protected readonly form = signal<RegistrationForm | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly sending = signal(false);
  protected readonly sendError = signal<string | null>(null);
  protected readonly fileNumber = signal<number | null>(null);
  protected readonly sent = signal(false);
  protected readonly touched = signal<Partial<Record<Field, boolean>>>({});
  protected readonly triedToSend = signal(false);

  protected readonly app = signal<Application>({
    studyLevelId: '',
    studyRhythm: '',
    firstName: '',
    lastName: '',
    gender: '',
    birthDate: '',
    birthPlace: '',
    maritalStatus: '',
    nationality: '',
    phoneCode: '+216',
    phone: '',
    email: '',
    idDocumentType: '',
    idDocumentNumber: '',
    country: 'Tunisie',
    governorate: '',
    city: '',
    addressLine: '',
    baccalaureateCountry: '',
    baccalaureateYear: '',
    baccalaureateSection: '',
    lastStudyCountry: '',
    lastStudyInstitution: '',
    lastStudyDiploma: '',
    lastStudySpecialty: '',
    lastStudyLevel: '',
    lastStudyYear: '',
    consent: false,
    website: '',
  });

  protected readonly rhythms = Object.entries(STUDY_RHYTHM_LABELS);
  protected readonly maritalStatuses = Object.entries(MARITAL_STATUS_LABELS);
  protected readonly idTypes = Object.entries(ID_DOCUMENT_LABELS);
  protected readonly phoneCodes = PHONE_CODES;
  protected readonly bacSections = BAC_SECTIONS;
  protected readonly countries = toOptions(countryNames());
  protected readonly nationalities = toOptions(NATIONALITIES);
  protected readonly governorates = toOptions(Object.keys(TUNISIA_GOVERNORATES).sort((a, b) => a.localeCompare(b, 'fr')));
  protected readonly institutions = toOptions(TUNISIAN_INSTITUTIONS);
  protected readonly maxYear = new Date().getFullYear();

  protected readonly levelOptions = computed<ComboOption[]>(() => {
    const rhythm = this.app().studyRhythm;
    return (this.form()?.levels ?? [])
      .filter((l) => !rhythm || !l.rhythm || l.rhythm === 'OTHER' || l.rhythm === rhythm)
      .map((l) => ({ value: l.id, label: l.name, hint: l.rhythm ? (STUDY_RHYTHM_LABELS[l.rhythm] ?? null) : null }));
  });
  protected readonly inTunisia = computed(() => this.app().country === 'Tunisie');
  protected readonly cities = computed(() => toOptions(TUNISIA_GOVERNORATES[this.app().governorate] ?? []));
  protected readonly lastStudyInTunisia = computed(() => this.app().lastStudyCountry === 'Tunisie');

  /** The message of each wrong field (empty when it is right). */
  protected readonly errors = computed<Partial<Record<Field, string>>>(() => {
    const a = this.app();
    const e: Partial<Record<Field, string>> = {};
    const need = (field: Field, message = 'Ce champ est obligatoire.') => {
      if (!String(a[field] ?? '').trim()) {
        e[field] = message;
      }
    };
    need('studyLevelId', 'Choisissez le niveau.');
    need('studyRhythm', 'Choisissez le mode d’études.');
    need('firstName');
    need('lastName');
    need('gender', 'Choisissez le genre.');
    need('birthDate');
    if (a.birthDate) {
      const age = (Date.now() - new Date(a.birthDate).getTime()) / (365.25 * 24 * 3600 * 1000);
      if (age < 15 || age > 90) {
        e.birthDate = 'Vérifiez la date de naissance.';
      }
    }
    need('birthPlace');
    need('maritalStatus', 'Choisissez la situation familiale.');
    need('nationality', 'Choisissez la nationalité.');
    const digits = a.phone.replace(/\s/g, '');
    if (!digits) {
      e.phone = 'Ce champ est obligatoire.';
    } else if (a.phoneCode === '+216' ? !/^[2-9]\d{7}$/.test(digits) : !/^\d{6,14}$/.test(digits)) {
      e.phone = a.phoneCode === '+216' ? 'Un numéro tunisien a 8 chiffres.' : 'Vérifiez le numéro.';
    }
    if (!a.email.trim()) {
      e.email = 'Ce champ est obligatoire.';
    } else if (!EMAIL.test(a.email.trim())) {
      e.email = 'Exemple : nom@email.com';
    }
    need('idDocumentType', 'Choisissez le type de pièce.');
    need('idDocumentNumber');
    if (a.idDocumentType === 'CIN' && a.idDocumentNumber && !/^\d{8}$/.test(a.idDocumentNumber.replace(/\s/g, ''))) {
      e.idDocumentNumber = 'Une CIN a 8 chiffres.';
    }
    need('country');
    need('governorate');
    need('city');
    need('addressLine');
    need('baccalaureateCountry');
    need('baccalaureateYear');
    const bacYear = Number(a.baccalaureateYear);
    if (a.baccalaureateYear && (!Number.isInteger(bacYear) || bacYear < 1960 || bacYear > this.maxYear)) {
      e.baccalaureateYear = `Une année entre 1960 et ${this.maxYear}.`;
    }
    need('baccalaureateSection', 'Choisissez la section.');
    const lastYear = Number(a.lastStudyYear);
    if (a.lastStudyYear && (!Number.isInteger(lastYear) || lastYear < 1960 || lastYear > this.maxYear)) {
      e.lastStudyYear = `Une année entre 1960 et ${this.maxYear}.`;
    }
    if (!a.consent) {
      e.consent = 'Cochez cette case pour envoyer votre préinscription.';
    }
    return e;
  });

  protected readonly errorCount = computed(() => Object.keys(this.errors()).length);

  constructor() {
    this.api.get<RegistrationForm>('/public/registration/form').subscribe({
      next: (form) => this.form.set(form),
      error: (e) => this.loadError.set(errorMessage(e)),
    });
  }

  protected set<K extends Field>(field: K, value: Application[K]): void {
    this.app.update((a) => {
      const next = { ...a, [field]: value };
      if (field === 'country' && value !== a.country) {
        next.governorate = '';
        next.city = '';
      }
      if (field === 'governorate' && value !== a.governorate) {
        next.city = '';
      }
      if (field === 'lastStudyCountry' && value !== a.lastStudyCountry) {
        next.lastStudyInstitution = '';
      }
      if (field === 'studyLevelId') {
        const level = this.form()?.levels.find((l) => l.id === value);
        if (level?.rhythm === 'DAY' || level?.rhythm === 'EVENING') {
          next.studyRhythm = level.rhythm;
        }
      }
      return next;
    });
  }

  protected touch(field: Field): void {
    this.touched.update((t) => ({ ...t, [field]: true }));
  }

  /** The error to show now: after the field was left, or once the candidate tried to send. */
  protected shown(field: Field): string | null {
    return this.touched()[field] || this.triedToSend() ? (this.errors()[field] ?? null) : null;
  }

  protected submit(): void {
    this.triedToSend.set(true);
    this.sendError.set(null);
    if (this.errorCount() > 0) {
      const first = document.querySelector<HTMLElement>('.reg [aria-invalid="true"]');
      first?.focus();
      first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    const a = this.app();
    this.sending.set(true);
    this.api
      .post<{ fileNumber: number | null }>('/public/registration', {
        studyLevelId: a.studyLevelId,
        studyRhythm: a.studyRhythm,
        firstName: a.firstName.trim(),
        lastName: a.lastName.trim(),
        gender: a.gender,
        birthDate: a.birthDate,
        birthPlace: a.birthPlace.trim(),
        maritalStatus: a.maritalStatus,
        nationality: a.nationality,
        mobile: `${a.phoneCode} ${a.phone.replace(/\s/g, '')}`,
        email: a.email.trim(),
        idDocumentType: a.idDocumentType,
        idDocumentNumber: a.idDocumentNumber.replace(/\s/g, ''),
        country: a.country,
        governorate: a.governorate.trim(),
        city: a.city.trim(),
        addressLine: a.addressLine.trim(),
        baccalaureateCountry: a.baccalaureateCountry,
        baccalaureateYear: Number(a.baccalaureateYear),
        baccalaureateSection: a.baccalaureateSection,
        lastStudyCountry: a.lastStudyCountry || null,
        lastStudyInstitution: a.lastStudyInstitution.trim() || null,
        lastStudyDiploma: a.lastStudyDiploma.trim() || null,
        lastStudySpecialty: a.lastStudySpecialty.trim() || null,
        lastStudyLevel: a.lastStudyLevel.trim() || null,
        lastStudyYear: a.lastStudyYear ? Number(a.lastStudyYear) : null,
        consent: a.consent,
        website: a.website,
      })
      .subscribe({
        next: (r) => {
          this.sending.set(false);
          this.fileNumber.set(r.fileNumber);
          this.sent.set(true);
          window.scrollTo({ top: 0 });
        },
        error: (e) => {
          this.sending.set(false);
          this.sendError.set(errorMessage(e));
        },
      });
  }
}
