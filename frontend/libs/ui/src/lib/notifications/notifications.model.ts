import { IconName } from '../icon/icon.component';
import { Routes } from '@angular/router';

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  /** The screen it opens in this app ("/etats?mois=2026-11"), if any. */
  link?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  createdAt: string;
  readAt: string | null;
}

/**
 * Pages a notification can open when it has no link of its own, by kind and by target: the first one this
 * portal has wins (an absence opens "/absences" for a student, "/seances" for a teacher, "/assiduite" for staff).
 */
const PAGES_BY_TARGET: Record<string, string[]> = {
  Installment: ['/paiements', '/echeances-retard', '/finances'],
  Payment: ['/paiements', '/finances'],
  TeacherPayment: ['/honoraires', '/paiement-enseignants'],
  TeacherStatement: ['/etats', '/honoraires/etats'],
  TeacherStatementAnswer: ['/etats', '/honoraires/etats'],
  ExamSession: ['/notes', '/seances', '/calendrier-examens'],
  ReportCard: ['/notes', '/bulletins'],
  GradeGrid: ['/notes', '/saisie-notes'],
  Session: ['/emploi-du-temps', '/seances', '/emplois-du-temps'],
  Internship: ['/stage', '/stages'],
};

const PAGES_BY_TYPE: Record<string, string[]> = {
  MESSAGE: ['/messages'],
  DISCUSSION: ['/messages'],
  NEWS: ['/actualites'],
  MEETING: ['/reunions'],
  ABSENCE: ['/absences', '/seances', '/assiduite'],
  CALL: ['/seances', '/feuilles-appel'],
  GRADE: ['/notes', '/saisie-notes'],
  INTERNSHIP: ['/stage', '/stages'],
  INVIGILATION: ['/seances', '/calendrier-examens'],
  DOCUMENT: ['/demandes'],
  REQUEST: ['/demandes'],
};

/** The fixed pages of a portal ("/notes", "/honoraires/etats"), from its routes; pages with a parameter are left out. */
export function portalPages(routes: Routes, parent = ''): Set<string> {
  const pages = new Set<string>();
  for (const route of routes) {
    const path = route.path ?? '';
    if (path.includes(':') || path.includes('*')) {
      continue;
    }
    const full = path ? `${parent}/${path}` : parent;
    pages.add(full || '/');
    for (const child of portalPages(route.children ?? [], full)) {
      pages.add(child);
    }
  }
  return pages;
}

/** Where a notification leads in a portal whose top-level pages are `pages` ("/messages", "/notes"...); null if nowhere. */
export function notificationLink(
  n: { type: string; link?: string | null; targetType?: string | null; targetId?: string | null },
  pages: ReadonlySet<string>,
): string | null {
  if (n.link) {
    return n.link;
  }
  if ((n.type === 'MESSAGE' || n.targetType === 'Message') && n.targetId && pages.has('/messages')) {
    return `/messages?open=${n.targetId}`;
  }
  // The kind decides (an absence opens the absences, not the timetable of its session), except for a request,
  // whose target says what it is about (a payment, a statement...).
  const byTarget = PAGES_BY_TARGET[n.targetType ?? ''] ?? [];
  const byType = PAGES_BY_TYPE[n.type] ?? [];
  const candidates = n.type === 'REQUEST' ? [...byTarget, ...byType] : [...byType, ...byTarget];
  return candidates.find((page) => pages.has(page)) ?? null;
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

/** The icon of each kind of notification. */
export const NOTIFICATION_ICON: Record<string, IconName> = {
  ABSENCE: 'clock',
  CALL: 'check',
  GRADE: 'chart',
  DOCUMENT: 'file',
  INTERNSHIP: 'briefcase',
  INVIGILATION: 'eye',
  MESSAGE: 'inbox',
  DISCUSSION: 'message',
  NEWS: 'megaphone',
  REQUEST: 'clipboard',
  OTHER: 'bell',
};

/** The day heading a notification goes under: today, yesterday, this week (7 days), then older. */
export function dayGroup(iso: string, now: Date = new Date()): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(new Date(iso))) / 86_400_000);
  if (days <= 0) {
    return 'Aujourd’hui';
  }
  if (days === 1) {
    return 'Hier';
  }
  return days < 7 ? 'Cette semaine' : 'Plus ancien';
}

/** Whether notifications of that type are shown in the app (on unless the person turned them off). */
export function isShown(preferences: Preference[], type: string): boolean {
  return preferences.find((p) => p.type === type)?.inApp ?? true;
}
