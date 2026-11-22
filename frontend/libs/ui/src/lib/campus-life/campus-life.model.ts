/** An open survey (GET /api/me/surveys). Options of choice questions come as a JSON array string. */
export interface Survey {
  id: string;
  title: string;
  description: string | null;
  closesAt: string | null;
  anonymous: boolean;
  answered: boolean | null;
  questions: SurveyQuestion[];
}

export interface SurveyQuestion {
  id: string;
  orderIndex: number;
  text: string;
  questionType: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TEXT' | 'RATING';
  optionsJson: string | null;
  required: boolean;
}

/** A canteen menu (GET /api/me/canteen-menus). */
export interface Menu {
  id: string;
  menuDate: string;
  mealType: string;
  items: string;
  price: number | null;
}

/** The person's reservation (GET /api/me/meal-reservations). */
export interface Reservation {
  id: string;
  menuId: string;
  menuDate: string;
  mealType: string;
  status: string;
}

export const MEAL_TYPE: Record<string, string> = {
  BREAKFAST: 'Petit-déjeuner',
  LUNCH: 'Déjeuner',
  DINNER: 'Dîner',
};

export const RATINGS = ['1', '2', '3', '4', '5'];

/** The choices of a question, or an empty list when it has none (or the JSON is broken). */
export function optionsOf(question: SurveyQuestion): string[] {
  if (!question.optionsJson) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(question.optionsJson);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

/** The first required question left empty, or null when the answers can be sent. */
export function missingAnswer(survey: Survey, answers: Record<string, string>): SurveyQuestion | null {
  return survey.questions.find((q) => q.required && !(answers[q.id] ?? '').trim()) ?? null;
}

/** Ticks or unticks one choice of a multiple-choice answer, kept as "a, b". */
export function toggleChoice(current: string | undefined, choice: string): string {
  const chosen = (current ?? '').split(', ').filter((c) => c !== '');
  const next = chosen.includes(choice) ? chosen.filter((c) => c !== choice) : [...chosen, choice];
  return next.join(', ');
}

/** The active reservation of a menu, if any. */
export function reservationOf(reservations: Reservation[], menuId: string): Reservation | undefined {
  return reservations.find((r) => r.menuId === menuId && r.status === 'RESERVED');
}
