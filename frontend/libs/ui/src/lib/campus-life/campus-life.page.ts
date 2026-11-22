import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ApiService, errorMessage } from '@edu/core';
import {
  MEAL_TYPE,
  Menu,
  RATINGS,
  Reservation,
  Survey,
  SurveyQuestion,
  missingAnswer,
  optionsOf,
  reservationOf,
  toggleChoice,
} from './campus-life.model';

/** Vie du campus: the surveys to answer and the canteen menus to reserve. Shared by students and teachers. */
@Component({
  selector: 'edu-campus-life-page',
  imports: [DatePipe, DecimalPipe],
  templateUrl: './campus-life.page.html',
})
export class CampusLifePage {
  private readonly api = inject(ApiService);

  protected readonly mealType = MEAL_TYPE;
  protected readonly ratings = RATINGS;
  protected readonly options = optionsOf;
  protected readonly surveys = signal<Survey[]>([]);
  protected readonly menus = signal<Menu[]>([]);
  protected readonly reservations = signal<Reservation[]>([]);
  protected readonly openSurvey = signal<Survey | null>(null);
  protected readonly answers = signal<Record<string, string>>({});
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  constructor() {
    this.loadSurveys();
    this.loadMenus();
    this.loadReservations();
  }

  protected start(survey: Survey): void {
    this.openSurvey.set(survey);
    this.answers.set({});
    this.notice.set(null);
  }

  protected setAnswer(question: SurveyQuestion, value: string): void {
    this.answers.update((all) => ({ ...all, [question.id]: value }));
  }

  protected toggle(question: SurveyQuestion, choice: string): void {
    this.setAnswer(question, toggleChoice(this.answers()[question.id], choice));
  }

  protected isChosen(question: SurveyQuestion, choice: string): boolean {
    return (this.answers()[question.id] ?? '').split(', ').includes(choice);
  }

  protected submit(survey: Survey): void {
    const missing = missingAnswer(survey, this.answers());
    if (missing) {
      this.error.set(`Répondez à la question : ${missing.text}`);
      return;
    }
    this.api.post(`/me/surveys/${survey.id}/responses`, { answers: this.answers() }).subscribe({
      next: () => {
        this.openSurvey.set(null);
        this.error.set(null);
        this.notice.set('Merci, votre réponse est enregistrée.');
        this.loadSurveys();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected reservationFor(menu: Menu): Reservation | undefined {
    return reservationOf(this.reservations(), menu.id);
  }

  protected reserve(menu: Menu): void {
    this.api.post<Reservation>('/me/meal-reservations', { menuId: menu.id }).subscribe({
      next: () => this.loadReservations(),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected cancel(reservation: Reservation): void {
    this.api.delete(`/me/meal-reservations/${reservation.id}`).subscribe({
      next: () => this.loadReservations(),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadSurveys(): void {
    this.api.get<Survey[]>('/me/surveys').subscribe({
      next: (list) => {
        this.surveys.set(list);
        this.loading.set(false);
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.loading.set(false);
      },
    });
  }

  private loadMenus(): void {
    this.api.get<Menu[]>('/me/canteen-menus').subscribe({
      next: (list) => this.menus.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadReservations(): void {
    this.api.get<Reservation[]>('/me/meal-reservations').subscribe({
      next: (list) => this.reservations.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
