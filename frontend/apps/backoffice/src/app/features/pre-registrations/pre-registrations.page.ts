import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { KeyValuePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import {
  ApiService,
  BAC_SECTIONS,
  ID_DOCUMENT_LABELS,
  LocalizedText,
  MARITAL_STATUS_LABELS,
  NATIONALITIES,
  PRE_REGISTRATION_STATUS_LABELS,
  PageResponse,
  STUDY_RHYTHM_LABELS,
  SessionService,
  TUNISIA_GOVERNORATES,
  UNITEK_CONFIG,
  errorMessage,
  messageOfCode,
} from '@edu/core';
import { ComboboxComponent, ConfirmService, ModalComponent, toastSignal, UiColumns } from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import {
  AX_ICON,
  avatarOf,
  downloadCsv,
  initialsOf,
  pageWindow,
  plural,
  shortDate,
  today,
  columnLayout,
} from '../../shared/ax-list';

type Status = 'SUBMITTED' | 'ACCEPTED' | 'REJECTED';
type Etat = 'all' | Status;

/** GET /api/scolarite/pre-registrations: one candidate's request. */
export interface PreRegistration {
  id: string;
  recordNumber: number;
  status: Status;
  createdAt: string;
  academicYearId: string;
  studyLevelId: string;
  studyRhythm: string | null;
  firstName: string;
  lastName: string;
  gender: string | null;
  birthDate: string | null;
  birthPlace: string | null;
  maritalStatus: string | null;
  nationality: string | null;
  mobile: string | null;
  email: string;
  idDocumentType: string | null;
  idDocumentNumber: string | null;
  country: string | null;
  governorate: string | null;
  city: string | null;
  addressLine: string | null;
  baccalaureateCountry: string | null;
  baccalaureateYear: number | null;
  baccalaureateSection: string | null;
  lastStudyCountry: string | null;
  lastStudyInstitution: string | null;
  lastStudyDiploma: string | null;
  lastStudySpecialty: string | null;
  lastStudyLevel: string | null;
  lastStudyYear: number | null;
  decisionNote: string | null;
  reviewedAt: string | null;
  studentId: string | null;
  enrollmentId: string | null;
  paymentModeId: string | null;
  documents: number;
}

interface AdmissionDocument {
  id: string;
  label: string;
  fileName: string | null;
  uploadedAt: string;
}

interface Level {
  id: string;
  code: string;
  name: LocalizedText;
}

interface PaymentMode {
  id: string;
  code: string;
  label: string;
  active: boolean;
  percentThisYear: number;
}

interface BatchResult {
  done: string[];
  failed: { id: string; code: string; message: string }[];
}

interface Head {
  key: string;
  label: string;
  sort: string | null;
}

const HEADS: Head[] = [
  { key: 'num', label: 'N°', sort: 'recordNumber' },
  { key: 'name', label: 'Candidat', sort: 'lastName' },
  { key: 'level', label: 'Niveau', sort: 'studyLevelId' },
  { key: 'rhythm', label: 'Mode', sort: 'studyRhythm' },
  { key: 'id', label: 'Pièce', sort: null },
  { key: 'bac', label: 'Bac', sort: 'baccalaureateYear' },
  { key: 'date', label: 'Reçue le', sort: 'createdAt' },
  { key: 'status', label: 'Statut', sort: 'status' },
];

/** The colour of each status (chip dot and badge). */
const TONE: Record<Status, { dot: string; cls: string }> = {
  SUBMITTED: { dot: '#2C5AD6', cls: 'ax-pill-blue' },
  ACCEPTED: { dot: '#1E8E5A', cls: 'ax-pill-green' },
  REJECTED: { dot: '#C8323C', cls: 'ax-pill-red' },
};

/** The form of the edit pop-up (every field as text, like the public form). */
type Draft = Record<string, string>;

const EDITABLE = [
  'firstName',
  'lastName',
  'gender',
  'birthDate',
  'birthPlace',
  'maritalStatus',
  'nationality',
  'mobile',
  'email',
  'idDocumentType',
  'idDocumentNumber',
  'country',
  'governorate',
  'city',
  'addressLine',
  'baccalaureateCountry',
  'baccalaureateYear',
  'baccalaureateSection',
  'lastStudyCountry',
  'lastStudyInstitution',
  'lastStudyDiploma',
  'lastStudySpecialty',
  'lastStudyLevel',
  'lastStudyYear',
  'studyLevelId',
  'studyRhythm',
] as const;

/**
 * Préinscriptions: the candidates' requests of the year chosen in the top bar, in the « États de réalisation »
 * design. The list is paged and filtered on the server (thousands of requests in September); counters above it
 * filter by status. One or many requests are put under review, accepted (with the payment mode of the fees) or
 * refused (with the reason, emailed to the candidate), exported to CSV or deleted.
 */
@Component({
  selector: 'edu-pre-registrations-page',
  imports: [ComboboxComponent, FormsModule, KeyValuePipe, ModalComponent, RouterLink, UiColumns],
  templateUrl: './pre-registrations.page.html',
})
export class PreRegistrationsPage {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  protected readonly session = inject(SessionService);
  private readonly workingYear = inject(CurrentYearService);

  protected readonly icon = AX_ICON;
  /** The public form on the student portal. */
  protected readonly publicForm = inject(UNITEK_CONFIG).portalUrls.STUDENT + '/registration';
  protected readonly heads = HEADS;
  protected readonly tone = TONE;
  protected readonly statusLabel = PRE_REGISTRATION_STATUS_LABELS as Record<Status, string>;
  protected readonly rhythmLabel = STUDY_RHYTHM_LABELS;
  protected readonly maritalLabel = MARITAL_STATUS_LABELS;
  protected readonly idLabel = ID_DOCUMENT_LABELS;
  protected readonly bacSections = BAC_SECTIONS;
  protected readonly governorates = Object.keys(TUNISIA_GOVERNORATES).sort((a, b) => a.localeCompare(b, 'fr'));
  protected readonly date = shortDate;
  protected readonly initials = initialsOf;
  protected readonly avatar = avatarOf;
  /** Columns shown (« Colonnes » button) and the filters, closed until « Filtres » is clicked. */
  protected readonly columnDefs = HEADS.map((h, i) => ({ key: h.key, label: h.label, fixed: i === 1 }));
  protected readonly visibleCols = signal(HEADS.map((h) => h.key));
  private readonly layout = computed(() =>
    columnLayout(
      '38px 52px minmax(180px, 1.5fr) minmax(120px, 1fr) 100px 92px 60px 100px 100px 132px',
      HEADS.map((h) => h.key),
      this.visibleCols(),
    ),
  );
  protected readonly cols = computed(() => this.layout().cols);
  protected readonly hiddenCols = computed(() => this.layout().hide || null);
  protected readonly filtersOpen = signal(false);

  protected readonly year = this.workingYear.year;
  protected readonly levels = signal<Level[]>([]);
  protected readonly modes = signal<PaymentMode[]>([]);
  protected readonly counts = signal<Record<Status, number> | null>(null);
  protected readonly rows = signal<PreRegistration[] | null>(null);
  protected readonly total = signal(0);
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');
  protected readonly busy = signal(false);

  protected readonly q = signal('');
  protected readonly levelFilter = signal('');
  protected readonly rhythmFilter = signal('');
  protected readonly govFilter = signal('');
  protected readonly bacFilter = signal('');
  protected readonly etat = signal<Etat>('all');
  /** Filters on the candidate's file (API key -> value, '' = none); a range uses <key>From / <key>To. */
  protected readonly fields = signal<Record<string, string>>({});
  protected readonly fieldCount = computed(() => Object.values(this.fields()).filter((v) => v.trim()).length);
  protected readonly nationalities = NATIONALITIES;
  protected readonly sort = signal<{ key: string; dir: 1 | -1 }>({ key: 'createdAt', dir: -1 });
  protected readonly page = signal(1);
  protected readonly pageSize = signal(25);
  /** The ticked requests, kept across pages. */
  protected readonly selected = signal<Record<string, PreRegistration>>({});
  protected readonly expanded = signal<string | null>(null);
  /** The pieces the accepted candidates added from their portal, by request. */
  protected readonly documents = signal<Record<string, AdmissionDocument[]>>({});

  /** The decision pop-up: accept (payment mode) or refuse (reason), for one or many requests. */
  protected readonly deciding = signal<{ status: 'ACCEPTED' | 'REJECTED'; rows: PreRegistration[] } | null>(null);
  protected decisionModeId = '';
  /** The study level an accepted candidate is placed in (their own choice by default). */
  protected decisionLevelId = '';
  protected decisionNote = '';
  protected readonly decisionError = signal<string | null>(null);

  protected readonly editing = signal<PreRegistration | null>(null);
  protected draft: Draft = {};
  protected readonly editError = signal<string | null>(null);

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly levelName = computed(() => {
    const names = new Map(this.levels().map((l) => [l.id, l.name?.fr ?? l.code]));
    return (id: string) => names.get(id) ?? '—';
  });
  protected readonly activeModes = computed(() => this.modes().filter((m) => m.active));
  protected readonly modeName = computed(() => {
    const names = new Map(this.modes().map((m) => [m.id, `${m.code} · ${m.label}`]));
    return (id: string | null) => (id ? (names.get(id) ?? '—') : '—');
  });

  protected readonly kpis = computed(() => {
    const c = this.counts();
    const n = (s: Status) => c?.[s] ?? 0;
    const all = c ? Object.values(c).reduce((a, b) => a + b, 0) : 0;
    return [
      {
        id: 'all' as Etat,
        label: 'Préinscriptions',
        value: all,
        hint: this.year()?.code ?? '',
        icon: AX_ICON.inbox,
        tone: 'blue',
      },
      {
        id: 'SUBMITTED' as Etat,
        label: 'À décider',
        value: n('SUBMITTED'),
        hint: 'À accepter ou refuser',
        icon: AX_ICON.clock,
        tone: 'amber',
      },
      {
        id: 'ACCEPTED' as Etat,
        label: 'Acceptées',
        value: n('ACCEPTED'),
        hint: 'Devenues étudiants',
        icon: AX_ICON.check,
        tone: 'green',
      },
      {
        id: 'REJECTED' as Etat,
        label: 'Refusées',
        value: n('REJECTED'),
        hint: 'Motif envoyé au candidat',
        icon: AX_ICON.close,
        tone: 'red',
      },
    ];
  });

  protected readonly chips = computed(() => {
    const c = this.counts();
    const all = c ? Object.values(c).reduce((a, b) => a + b, 0) : 0;
    return [
      { id: 'all' as Etat, label: 'Toutes', dot: '#8A93A6', count: all },
      ...(Object.keys(TONE) as Status[]).map((s) => ({
        id: s as Etat,
        label: this.statusLabel[s],
        dot: TONE[s].dot,
        count: c?.[s] ?? 0,
      })),
    ];
  });

  protected readonly selection = computed(() => Object.values(this.selected()));
  /** A waiting request can be accepted or refused; a refused one can still be accepted. */
  protected readonly selAccept = computed(() => this.selection().filter((r) => this.canDecide(r)));
  protected readonly selRefuse = computed(() => this.selection().filter((r) => r.status === 'SUBMITTED'));
  protected readonly selDelete = computed(() => this.selection().filter((r) => r.status !== 'ACCEPTED'));
  protected readonly allChecked = computed(() => {
    const rows = this.rows() ?? [];
    return rows.length > 0 && rows.every((r) => this.selected()[r.id]);
  });
  protected readonly anyFilter = computed(
    () =>
      !!(
        this.q() ||
        this.levelFilter() ||
        this.rhythmFilter() ||
        this.govFilter() ||
        this.bacFilter() ||
        this.etat() !== 'all' ||
        this.fieldCount() > 0
      ),
  );
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  protected readonly pages = computed(() => pageWindow(this.page(), this.pageCount()));
  protected readonly pageText = computed(() => {
    const t = this.total();
    if (t === 0) {
      return 'Aucune préinscription';
    }
    const from = (this.page() - 1) * this.pageSize() + 1;
    return `${from}–${Math.min(t, this.page() * this.pageSize())} sur ${t}`;
  });

  constructor() {
    this.api.get<Level[]>('/parametrage/study-levels').subscribe({ next: (l) => this.levels.set(l) });
    this.api.get<PaymentMode[]>('/finances/payment-modes').subscribe({ next: (m) => this.modes.set(m) });
    this.workingYear.load();
    effect(() => {
      const id = this.year()?.id;
      if (id) {
        untracked(() => {
          this.selected.set({});
          this.page.set(1);
          this.reload();
        });
      }
    });
  }

  /** The list's query: the year, the filters, the page and the order. */
  private params(paged: boolean): Record<string, string> {
    const p: Record<string, string> = { academicYearId: this.year()?.id ?? '' };
    const put = (k: string, v: string) => {
      if (v) {
        p[k] = v;
      }
    };
    put('q', this.q().trim());
    put('studyLevelId', this.levelFilter());
    put('studyRhythm', this.rhythmFilter());
    put('governorate', this.govFilter());
    put('baccalaureateSection', this.bacFilter());
    for (const [key, value] of Object.entries(this.fields())) {
      put(key, value.trim());
    }
    if (this.etat() !== 'all') {
      p['status'] = this.etat();
    }
    const s = this.sort();
    p['sort'] = `${s.key},${s.dir === 1 ? 'asc' : 'desc'}`;
    if (paged) {
      p['page'] = String(this.page() - 1);
      p['size'] = String(this.pageSize());
    }
    return p;
  }

  protected reload(): void {
    const yearId = this.year()?.id;
    if (!yearId) {
      return;
    }
    this.api.get<PageResponse<PreRegistration>>('/scolarite/pre-registrations', this.params(true)).subscribe({
      next: (r) => {
        this.rows.set(r.content);
        this.total.set(r.totalElements);
        this.error.set(null);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<Record<Status, number>>('/scolarite/pre-registrations/counts', { academicYearId: yearId }).subscribe({
      next: (c) => this.counts.set(c),
    });
  }

  protected setFilter(filter: 'level' | 'rhythm' | 'gov' | 'bac', value: string): void {
    ({ level: this.levelFilter, rhythm: this.rhythmFilter, gov: this.govFilter, bac: this.bacFilter })[filter].set(
      value,
    );
    this.page.set(1);
    this.reload();
  }

  protected setField(key: string, value: string): void {
    this.fields.update((f) => ({ ...f, [key]: value }));
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.page.set(1);
      this.reload();
    }, 300);
  }

  protected field(key: string): string {
    return this.fields()[key] ?? '';
  }

  protected search(value: string): void {
    this.q.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.page.set(1);
      this.reload();
    }, 300);
  }

  protected pickEtat(etat: Etat): void {
    this.etat.set(this.etat() === etat && etat !== 'all' ? 'all' : etat);
    this.page.set(1);
    this.reload();
  }

  protected clearFilters(): void {
    this.q.set('');
    this.levelFilter.set('');
    this.rhythmFilter.set('');
    this.govFilter.set('');
    this.bacFilter.set('');
    this.fields.set({});
    this.etat.set('all');
    this.page.set(1);
    this.reload();
  }

  protected sortBy(h: Head): void {
    if (!h.sort) {
      return;
    }
    const s = this.sort();
    this.sort.set({ key: h.sort, dir: s.key === h.sort ? (s.dir === 1 ? -1 : 1) : 1 });
    this.reload();
  }

  protected sortIcon(h: Head): string {
    const s = this.sort();
    return s.key !== h.sort ? 'm7 15 5 5 5-5M7 9l5-5 5 5' : s.dir === 1 ? 'm7 14 5-5 5 5' : 'm7 10 5 5 5-5';
  }

  protected goTo(page: number): void {
    this.page.set(Math.min(Math.max(1, page), this.pageCount()));
    this.reload();
  }

  protected setPageSize(size: string): void {
    this.pageSize.set(Number(size));
    this.page.set(1);
    this.reload();
  }

  protected toggle(r: PreRegistration): void {
    this.selected.update((s) => {
      const next = { ...s };
      if (next[r.id]) {
        delete next[r.id];
      } else {
        next[r.id] = r;
      }
      return next;
    });
  }

  protected toggleAll(): void {
    const rows = this.rows() ?? [];
    const all = this.allChecked();
    this.selected.update((s) => {
      const next = { ...s };
      rows.forEach((r) => (all ? delete next[r.id] : (next[r.id] = r)));
      return next;
    });
  }

  protected toggleDetail(r: PreRegistration): void {
    this.expanded.set(this.expanded() === r.id ? null : r.id);
    if (this.expanded() === r.id && r.documents > 0) {
      this.api.get<AdmissionDocument[]>(`/scolarite/pre-registrations/${r.id}/documents`).subscribe({
        next: (docs) => this.documents.update((all) => ({ ...all, [r.id]: docs })),
      });
    }
  }

  protected openDocument(r: PreRegistration, d: AdmissionDocument): void {
    this.api.get<{ url: string }>(`/scolarite/pre-registrations/${r.id}/documents/${d.id}/link`).subscribe({
      next: (link) => window.open(link.url, '_blank', 'noopener'),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected openDecision(status: 'ACCEPTED' | 'REJECTED', rows: PreRegistration[]): void {
    this.decisionModeId = '';
    // Their own choice of level when they all asked the same one.
    const asked = new Set(rows.map((r) => r.studyLevelId));
    this.decisionLevelId = asked.size === 1 ? rows[0].studyLevelId : '';
    this.decisionNote = '';
    this.decisionError.set(null);
    this.deciding.set({ status, rows });
  }

  protected decide(): void {
    const d = this.deciding();
    if (!d) {
      return;
    }
    if (d.status === 'ACCEPTED' && !this.decisionLevelId) {
      this.decisionError.set('Choisissez le niveau où placer l’étudiant.');
      return;
    }
    if (d.status === 'REJECTED' && !this.decisionNote.trim()) {
      this.decisionError.set('Indiquez le motif du refus : il est envoyé au candidat.');
      return;
    }
    this.deciding.set(null);
    this.changeStatus(
      d.rows,
      d.status,
      d.status === 'REJECTED' ? this.decisionNote.trim() : null,
      d.status === 'ACCEPTED' ? this.decisionModeId || null : null,
      d.status === 'ACCEPTED' ? this.decisionLevelId : null,
    );
  }

  private changeStatus(
    rows: PreRegistration[],
    status: Status,
    note: string | null,
    paymentModeId: string | null,
    studyLevelId: string | null = null,
  ): void {
    if (rows.length === 0) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api
      .post<BatchResult>('/scolarite/pre-registrations/status', {
        ids: rows.map((r) => r.id),
        status,
        note,
        studyLevelId,
        paymentModeId,
      })
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          this.selected.set({});
          const verb: Record<string, string> = {
            ACCEPTED: 'acceptée',
            REJECTED: 'refusée',
            SUBMITTED: 'remise à étudier',
          };
          const done = result.done.length;
          let text = `${plural(done, 'préinscription')} ${verb[status]}${done > 1 ? 's' : ''}.`;
          if (status === 'ACCEPTED' && done > 0) {
            text +=
              ' Les étudiants et leurs inscriptions en attente sont créés ; leurs identifiants partent par email. Paiement et classe : depuis la fiche de l’étudiant.';
          }
          if (status === 'REJECTED' && done > 0) {
            text += ' Le motif est envoyé par email.';
          }
          this.notice.set(text);
          if (result.failed.length > 0) {
            const names = new Map(rows.map((r) => [r.id, `${r.lastName} ${r.firstName}`]));
            this.error.set(
              `${plural(result.failed.length, 'préinscription')} non changée${result.failed.length > 1 ? 's' : ''} : ` +
                result.failed
                  .map((f) => `${names.get(f.id) ?? f.id} (${messageOfCode(f.code, f.message)})`)
                  .join(' ; '),
            );
          }
          this.reload();
        },
        error: (e) => {
          this.busy.set(false);
          this.error.set(errorMessage(e));
        },
      });
  }

  protected async remove(rows: PreRegistration[]): Promise<void> {
    if (rows.length === 0) {
      return;
    }
    const one = rows.length === 1;
    const ok = await this.confirm.ask({
      title: one ? 'Supprimer la préinscription' : `Supprimer ${rows.length} préinscriptions`,
      message: one
        ? `La préinscription de ${rows[0].firstName} ${rows[0].lastName} disparaîtra de la liste.`
        : `Ces ${rows.length} préinscriptions disparaîtront de la liste. Les préinscriptions acceptées ne sont pas concernées.`,
      confirmLabel: 'Supprimer',
      danger: true,
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    forkJoin(
      rows.map((r) =>
        this.api.delete(`/archive/PreRegistrationRequest/${r.id}`).pipe(
          map(() => true),
          catchError(() => of(false)),
        ),
      ),
    ).subscribe((results) => {
      this.busy.set(false);
      this.selected.set({});
      const done = results.filter(Boolean).length;
      this.notice.set(`${plural(done, 'préinscription')} supprimée${done > 1 ? 's' : ''}.`);
      if (done < results.length) {
        this.error.set(`${results.length - done} préinscription(s) acceptée(s) n’ont pas été supprimées.`);
      }
      this.reload();
    });
  }

  protected exportSelection(): void {
    this.csv(this.selection(), `preinscriptions-selection-${today()}.csv`);
  }

  /** Every request matching the filters (all pages). */
  protected exportAll(): void {
    this.busy.set(true);
    this.api.get<PreRegistration[]>('/scolarite/pre-registrations', this.params(false)).subscribe({
      next: (rows) => {
        this.busy.set(false);
        this.csv(rows, `preinscriptions-${this.year()?.code ?? ''}-${today()}.csv`);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  private csv(rows: PreRegistration[], file: string): void {
    downloadCsv(
      file,
      [
        'N° dossier',
        'Nom',
        'Prénom',
        'Genre',
        'Date de naissance',
        'Lieu de naissance',
        'Situation familiale',
        'Nationalité',
        'Mobile',
        'Email',
        'Pièce',
        'Numéro',
        'Pays',
        'Gouvernorat',
        'Ville',
        'Adresse',
        'Niveau',
        'Mode d’études',
        'Pays du bac',
        'Année du bac',
        'Section',
        'Dernier établissement',
        'Diplôme',
        'Spécialité',
        'Statut',
        'Reçue le',
        'Mode de paiement',
        'Motif',
      ],
      rows.map((r) => [
        r.recordNumber,
        r.lastName,
        r.firstName,
        r.gender === 'FEMALE' ? 'F' : r.gender === 'MALE' ? 'M' : '',
        r.birthDate,
        r.birthPlace,
        this.maritalLabel[r.maritalStatus ?? ''] ?? '',
        r.nationality,
        r.mobile,
        r.email,
        this.idLabel[r.idDocumentType ?? ''] ?? '',
        r.idDocumentNumber,
        r.country,
        r.governorate,
        r.city,
        r.addressLine,
        this.levelName()(r.studyLevelId),
        this.rhythmLabel[r.studyRhythm ?? ''] ?? '',
        r.baccalaureateCountry,
        r.baccalaureateYear,
        r.baccalaureateSection,
        r.lastStudyInstitution,
        r.lastStudyDiploma,
        r.lastStudySpecialty,
        this.statusLabel[r.status],
        r.createdAt?.slice(0, 10),
        r.paymentModeId ? this.modeName()(r.paymentModeId) : '',
        r.decisionNote,
      ]),
    );
  }

  protected startEdit(r: PreRegistration): void {
    this.draft = Object.fromEntries(EDITABLE.map((k) => [k, r[k] == null ? '' : String(r[k])]));
    this.editError.set(null);
    this.editing.set(r);
  }

  protected saveEdit(): void {
    const r = this.editing();
    if (!r) {
      return;
    }
    const d = this.draft;
    const body: Record<string, unknown> = { ...d };
    body['baccalaureateYear'] = d['baccalaureateYear'] ? Number(d['baccalaureateYear']) : null;
    body['lastStudyYear'] = d['lastStudyYear'] ? Number(d['lastStudyYear']) : null;
    for (const k of EDITABLE) {
      if (body[k] === '') {
        body[k] = null;
      }
    }
    this.api.put<PreRegistration>(`/scolarite/pre-registrations/${r.id}`, body).subscribe({
      next: () => {
        this.editing.set(null);
        this.notice.set('Préinscription enregistrée.');
        this.reload();
      },
      error: (e) => this.editError.set(errorMessage(e)),
    });
  }

  protected studies(r: PreRegistration): string {
    return [r.lastStudyDiploma, r.lastStudySpecialty, r.lastStudyLevel].filter(Boolean).join(' · ');
  }

  protected canDecide(r: PreRegistration): boolean {
    return r.status === 'SUBMITTED' || r.status === 'REJECTED';
  }

  protected decisionTitle(): string {
    const d = this.deciding();
    if (!d) {
      return '';
    }
    const n = d.rows.length;
    const who = n === 1 ? `${d.rows[0].firstName} ${d.rows[0].lastName}` : `${n} candidats`;
    return d.status === 'ACCEPTED' ? `Accepter ${who}` : `Refuser ${who}`;
  }
}
