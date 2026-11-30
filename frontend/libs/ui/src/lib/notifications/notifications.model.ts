export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  /** The screen it opens in this app ("/etats?mois=2026-11"), if any. */
  link?: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface NewsItem {
  id: string;
  title: string;
  body: string | null;
  publishedAt: string;
}

/** A saved choice for one kind of notification (GET /api/me/notification-preferences). */
export interface Preference {
  type: string;
  inApp: boolean;
  push: boolean;
  email: boolean;
  sms: boolean;
}

/** The kinds of notification a person can switch off, with their label. */
export const NOTIFICATION_TYPE: Record<string, string> = {
  ABSENCE: 'Absences',
  CALL: 'Appels',
  GRADE: 'Notes',
  DOCUMENT: 'Demandes de documents',
  INTERNSHIP: 'Stages',
  INVIGILATION: 'Surveillances',
  MESSAGE: "Messages de l'établissement",
  DISCUSSION: 'Discussions',
  NEWS: 'Actualités',
  REQUEST: 'Demandes',
  OTHER: 'Autres',
};

/** Whether notifications of that type are shown in the app (on unless the person turned them off). */
export function isShown(preferences: Preference[], type: string): boolean {
  return preferences.find((p) => p.type === type)?.inApp ?? true;
}
