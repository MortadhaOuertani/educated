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

/** The open discussion with a message that just arrived live, unless it is already there (the sender's own copy). */
export function withMessage(chat: ChatMessage[], message: ChatMessage): ChatMessage[] {
  return chat.some((m) => m.id === message.id) ? chat : [...chat, message];
}

/** The discussions with the time of their last message updated, or null when the discussion is not in the list yet. */
export function withLastMessage(list: Conversation[], conversationId: string, sentAt: string): Conversation[] | null {
  if (!list.some((c) => c.id === conversationId)) {
    return null;
  }
  return list.map((c) => (c.id === conversationId ? { ...c, lastMessageAt: sentAt } : c));
}

/** A run of messages from the same person, sent close together: one name, one time, stacked bubbles. */
export interface MessageGroup {
  mine: boolean;
  senderUserId: string;
  messages: ChatMessage[];
}

/** One day of a discussion: its label ("Aujourd'hui", "Hier", "lundi 17 novembre") and its runs of messages. */
export interface ChatDay {
  key: string;
  label: string;
  groups: MessageGroup[];
}

/** Two messages from the same person further apart than this start a new run. */
const GROUP_GAP_MS = 5 * 60 * 1000;

function localDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** "Aujourd'hui", "Hier", or the date ("lundi 17 novembre", with the year when it is not this year). */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (localDay(date) === localDay(now)) {
    return "Aujourd'hui";
  }
  if (localDay(date) === localDay(yesterday)) {
    return 'Hier';
  }
  return date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
}

/** The discussion cut by day, and each day into runs of messages from the same person. */
export function groupChat(messages: ChatMessage[], myUserId: string | null, now: Date = new Date()): ChatDay[] {
  const days: ChatDay[] = [];
  for (const message of messages) {
    const key = localDay(new Date(message.sentAt));
    let day = days[days.length - 1];
    if (!day || day.key !== key) {
      day = { key, label: dayLabel(message.sentAt, now), groups: [] };
      days.push(day);
    }
    const group = day.groups[day.groups.length - 1];
    const last = group?.messages[group.messages.length - 1];
    const close = last && new Date(message.sentAt).getTime() - new Date(last.sentAt).getTime() < GROUP_GAP_MS;
    if (group && group.senderUserId === message.senderUserId && close) {
      group.messages.push(message);
    } else {
      day.groups.push({
        mine: message.senderUserId === myUserId,
        senderUserId: message.senderUserId,
        messages: [message],
      });
    }
  }
  return days;
}

/** Lower case and without accents, for the search in the list. */
export function plainText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}
