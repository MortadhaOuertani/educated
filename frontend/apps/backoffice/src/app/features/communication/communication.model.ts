export interface SentMessage {
  id: string;
  subject: string;
  audience: string;
  sentAt: string;
  recipients: number;
}

export interface News {
  id: string;
  title: string;
  audience: string;
  status: string;
  publishedAt: string | null;
}
