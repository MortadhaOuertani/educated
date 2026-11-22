import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, SessionService, addDays, errorMessage, isoDate } from '@edu/core';
import { AUDIENCES } from '../../shared/audiences';
import { Menu, Survey } from './campus.model';

/** Vie de l'établissement: canteen menus of the coming week and surveys. */
@Component({
  selector: 'edu-campus-page',
  imports: [DatePipe, FormsModule],
  templateUrl: './campus.page.html',
})
export class CampusPage {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

  protected readonly audiences = AUDIENCES;
  protected readonly canWriteMenus = this.session.can('CanteenMenu', 'CREATE');
  protected readonly canSurveys = this.session.can('Survey', 'READ');
  protected readonly menus = signal<Menu[]>([]);
  protected readonly surveys = signal<Survey[]>([]);
  protected readonly error = signal<string | null>(null);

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

  protected createMenu(): void {
    this.api
      .post('/vie-etablissement/canteen-menus', {
        menuDate: this.menuDate,
        mealType: this.mealType,
        items: this.items,
      })
      .subscribe({
        next: () => {
          this.items = '';
          this.loadMenus();
        },
        error: (e) => this.error.set(errorMessage(e)),
      });
  }

  protected createSurvey(): void {
    const survey = {
      title: this.surveyTitle,
      audience: this.surveyAudience,
      anonymous: this.anonymous,
      questions: [{ text: this.question, questionType: 'RATING', required: true }],
    };
    this.api.post('/vie-etablissement/surveys', survey).subscribe({
      next: () => {
        this.surveyTitle = '';
        this.question = '';
        this.loadSurveys();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadMenus(): void {
    const today = new Date();
    this.api
      .get<Menu[]>('/vie-etablissement/canteen-menus', { from: isoDate(today), to: isoDate(addDays(today, 7)) })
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
}
