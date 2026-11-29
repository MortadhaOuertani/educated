export interface SentMessage {
  id: string;
  subject: string;
  body?: string | null;
  audience: string;
  sentAt: string;
  recipients: number;
}

export interface News {
  id: string;
  title: string;
  body?: string | null;
  audience: string;
  status: string;
  publishedAt: string | null;
}
