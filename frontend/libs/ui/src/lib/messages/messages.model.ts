/** A message received from the establishment (GET /api/me/messages). */
export interface InboxItem {
  id: string;
  subject: string;
  body: string | null;
  category: string;
  sentAt: string;
  readAt: string | null;
}

/** A discussion between the signed-in person and someone else (GET /api/me/conversations). */
export interface Conversation {
  id: string;
  otherUserId: string | null;
  otherName: string | null;
  lastMessageAt: string | null;
}

export interface ChatMessage {
  id: string;
  senderUserId: string;
  content: string;
  sentAt: string;
}

/** Someone the person may write to (GET /api/me/contacts). */
export interface Contact {
  userId: string;
  name: string;
  kind: 'STUDENT' | 'TEACHER' | 'STAFF';
}

export const CONTACT_KIND: Record<string, string> = {
  TEACHER: 'Enseignant',
  STUDENT: 'Apprenant',
  STAFF: 'Administration',
};

export const MESSAGE_CATEGORY: Record<string, string> = {
  SCOLARITE: 'Scolarité',
  ADMINISTRATION: 'Administration',
  PEDAGOGY: 'Pédagogie',
  OTHER: 'Autre',
};

/** Most recent discussion first; discussions without any message yet go last. */
export function sortConversations(list: Conversation[]): Conversation[] {
  return [...list].sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''));
}
