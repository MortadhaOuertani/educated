import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, SessionService, addDays, errorMessage, isoDate } from '@edu/core';
import {
  RowAction,
  RowActionsComponent,
  RecordActionsDirective,
  RecordViewsComponent,
  RecordCard,
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  ModalComponent,
  applyFilters,
  optionsOf,
} from '@edu/ui';
import { AUDIENCES } from '../../shared/audiences';

const MEALS: Record<string, string> = { BREAKFAST: 'Petit-déjeuner', LUNCH: 'Déjeuner', DINNER: 'Dîner' };
const AUDIENCE_LABELS = Object.fromEntries(AUDIENCES.map((a) => [a.value, a.label]));
import { Menu, Survey } from './campus.model';
import { RecordActions } from '../../shared/record-actions.service';
import { day, money } from '../../shared/record-text';

/** Vie de l'établissement: canteen menus of the coming week and surveys. */
@Component({
  selector: 'edu-campus-page',
  imports: [
    RowActionsComponent,
    NgTemplateOutlet,
    RecordActionsDirective,
    RecordViewsComponent,
    DatePipe,
    FormsModule,
    IconComponent,
    ModalComponent,
    FilterBarComponent,
  ],
  templateUrl: './campus.page.html',
})
export class CampusPage {
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  private readonly session = inject(SessionService);

  protected readonly audiences = AUDIENCES;
  protected readonly canWriteMenus = this.session.can('CanteenMenu', 'CREATE');
  protected readonly canSurveys = this.session.can('Survey', 'READ');
  protected readonly menus = signal<Menu[]>([]);
  protected readonly surveys = signal<Survey[]>([]);
  protected readonly error = signal<string | null>(null);

  protected readonly meals = MEALS;
  protected readonly audienceLabels = AUDIENCE_LABELS;
  protected readonly menuFields: FilterField[] = [
    { key: 'menuDate', label: 'Date', type: 'date' },
    { key: 'mealType', label: 'Repas', type: 'select', options: optionsOf(MEALS) },
    { key: 'items', label: 'Plats' },
    { key: 'reserved', label: 'Réservations' },
  ];
  protected readonly menuFilters = signal<FilterValues>({});
  protected readonly shownMenus = computed(() => applyFilters(this.menus(), this.menuFields, this.menuFilters()));
  protected readonly menuCard = (m: ReturnType<typeof this.shownMenus>[number]): RecordCard => ({
    title: this.meals[m.mealType] ?? m.mealType,
    subtitle: m.items,
    group: day(m.menuDate),
    measure: { value: m.reserved, text: `${m.reserved} réservés` },
    facts: [
      ['Réservations', m.reserved],
      ['Prix', money(m.price)],
    ],
  });
  protected readonly surveyFields: FilterField[] = [
    { key: 'title', label: 'Titre' },
    { key: 'audience', label: 'Pour', type: 'select', options: optionsOf(AUDIENCE_LABELS) },
    {
      key: 'anonymous',
      label: 'Anonyme',
      type: 'select',
      options: [
        { value: 'true', label: 'Oui' },
        { value: 'false', label: 'Non' },
      ],
    },
    { key: 'responseCount', label: 'Réponses' },
  ];
  protected readonly surveyFilters = signal<FilterValues>({});
  protected readonly shownSurveys = computed(() =>
    applyFilters(this.surveys(), this.surveyFields, this.surveyFilters()),
  );
  protected readonly surveyCard = (s: ReturnType<typeof this.shownSurveys>[number]): RecordCard => ({
    title: s.title,
    subtitle: this.audienceLabels[s.audience] ?? s.audience,
    measure: { value: s.responseCount, text: `${s.responseCount} réponses` },
    status: s.anonymous ? { label: 'Anonyme', tone: '' } : null,
  });
  protected readonly menuOpen = signal(false);
  protected readonly surveyOpen = signal(false);

  protected editId: string | null = null;
  private edited: Survey | null = null;
  protected price: number | null = null;
  protected menuDate = '';
  protected mealType = 'LUNCH';
  protected items = '';
  protected surveyTitle = '';
  protected question = '';
  protected surveyAudience = 'STUDENTS';
  protected anonymous = true;

  constructor() {
    this.loadMenus();
    if (this.canSurveys) {
      this.loadSurveys();
    }
  }

  protected openMenu(m?: Menu): void {
    this.editId = m?.id ?? null;
    this.menuDate = m?.menuDate ?? '';
    this.mealType = m?.mealType ?? 'LUNCH';
    this.items = m?.items ?? '';
    this.price = m?.price ?? null;
    this.menuOpen.set(true);
  }

  protected createMenu(): void {
    const body = { menuDate: this.menuDate, mealType: this.mealType, items: this.items, price: this.price };
    this.save('/vie-etablissement/canteen-menus', body, () => {
      this.menuOpen.set(false);
      this.loadMenus();
    });
  }

  protected openSurvey(s?: Survey): void {
    this.editId = s?.id ?? null;
    this.edited = s ?? null;
    this.surveyTitle = s?.title ?? '';
    this.question = '';
    this.surveyAudience = s?.audience ?? 'STUDENTS';
    this.anonymous = s?.anonymous ?? true;
    this.surveyOpen.set(true);
  }

  protected createSurvey(): void {
    const body = {
      ...this.edited,
      title: this.surveyTitle,
      audience: this.surveyAudience,
      anonymous: this.anonymous,
      questions: this.edited?.questions ?? [{ text: this.question, questionType: 'RATING', required: true }],
    };
    this.save('/vie-etablissement/surveys', body, () => {
      this.surveyOpen.set(false);
      this.loadSurveys();
    });
  }

  protected closed(s: Survey): boolean {
    return !!s.closesAt && new Date(s.closesAt) <= new Date();
  }

  private save(path: string, body: object, done: () => void): void {
    const request = this.editId ? this.api.put(`${path}/${this.editId}`, body) : this.api.post(path, body);
    request.subscribe({
      next: () => {
        this.error.set(null);
        done();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadMenus(): void {
    const today = new Date();
    this.api
      .get<
        Menu[]
      >('/vie-etablissement/canteen-menus', { menuDateFrom: isoDate(today), menuDateTo: isoDate(addDays(today, 7)) })
      .subscribe({
        next: (list) => this.menus.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
  }

  private loadSurveys(): void {
    this.api.get<Survey[]>('/vie-etablissement/surveys').subscribe({
      next: (list) => this.surveys.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected menuActions(m: Menu): (RowAction | null)[] {
    const ref = { type: 'CanteenMenu', id: m.id, what: 'ce menu' };
    return [this.act.edit(ref, () => this.openMenu(m)), this.act.remove(ref, () => this.loadMenus())];
  }

  protected surveyActions(s: Survey): (RowAction | null)[] {
    const ref = { type: 'Survey', id: s.id, what: `le sondage « ${s.title} »` };
    const done = () => this.loadSurveys();
    return [
      this.act.edit(ref, () => this.openSurvey(s)),
      this.closed(s) ? this.act.state(ref, 'open', 'REOPEN', done) : this.act.state(ref, 'close', 'CLOSE', done),
      this.act.remove(ref, done),
    ];
  }
}
