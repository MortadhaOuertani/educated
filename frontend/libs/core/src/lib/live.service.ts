import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { OAuthService } from 'angular-oauth2-oidc';
import { Subject } from 'rxjs';
import { UNITEK_CONFIG } from './config';
import { EstablishmentStore } from './establishment-store';
import { ESTABLISHMENT_HEADER } from './establishment.interceptor';

/** A new notification, pushed by the server as it is created (GET /api/me/live, event "notification"). */
export interface LiveNotification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  targetType: string | null;
  targetId: string | null;
  /** The screen it opens in this app ("/etats?mois=2026-11"), if any. */
  link?: string | null;
  createdAt: string;
}

/** A new message in one of the person's discussions (event "chat"). */
export interface LiveChatMessage {
  conversationId: string;
  id: string;
  senderUserId: string;
  content: string;
  sentAt: string;
}

/**
 * New work for the staff, sent to the back office: a document request, an internship declaration, an absence proof
 * or a make-up request (event "work"). `kind` is the entity name used in permissions.
 */
export interface LiveWork {
  kind: 'DocumentRequest' | 'Internship' | 'StudentAbsenceRequest' | 'MakeUpRequest' | string;
  id: string;
  label: string;
}

/** One event of a Server-Sent Events stream: its name and its data (the text after "data:"). */
export interface ServerEvent {
  event: string;
  data: string;
}

/**
 * Reads one block of a Server-Sent Events stream (the lines between two blank lines). Returns null for a block
 * without data, such as the "keep-alive" comments the server sends to keep the connection open.
 */
export function parseServerEvent(block: string): ServerEvent | null {
  let event = 'message';
  const data: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith(':')) {
      continue;
    }
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
    if (field === 'event') {
      event = value;
    } else if (field === 'data') {
      data.push(value);
    }
  }
  return data.length === 0 ? null : { event, data: data.join('\n') };
}

/** Waits before reconnecting: 1 s, then twice as long each time, at most 30 s. */
const FIRST_RETRY_MS = 1000;
const LAST_RETRY_MS = 30000;

/**
 * The live connection of the signed-in person: new notifications and discussion messages arrive here as soon as
 * the server creates them, so screens update without reloading. The shell starts it once the person is signed in;
 * screens subscribe to `notifications` or `chatMessages`.
 *
 * It uses fetch() rather than EventSource because EventSource cannot send the sign-in token in a header.
 */
@Injectable({ providedIn: 'root' })
export class LiveService {
  private readonly oauth = inject(OAuthService);
  private readonly config = inject(UNITEK_CONFIG);
  private readonly establishment = inject(EstablishmentStore);

  readonly notifications = new Subject<LiveNotification>();
  readonly chatMessages = new Subject<LiveChatMessage>();
  readonly work = new Subject<LiveWork>();
  /** True while the connection is open. */
  readonly connected = signal(false);

  private controller: AbortController | null = null;
  private retryDelay = FIRST_RETRY_MS;

  /** Opens the connection (once; calling it again does nothing). */
  start(): void {
    if (!this.controller) {
      void this.connect();
    }
  }

  stop(): void {
    this.controller?.abort();
    this.controller = null;
    this.connected.set(false);
  }

  private async connect(): Promise<void> {
    const controller = new AbortController();
    this.controller = controller;
    try {
      const headers: Record<string, string> = {
        Accept: 'text/event-stream',
        Authorization: `Bearer ${this.oauth.getAccessToken()}`,
      };
      const establishmentId = this.establishment.selected();
      if (establishmentId) {
        headers[ESTABLISHMENT_HEADER] = establishmentId;
      }
      const response = await fetch(`${this.config.apiUrl}/me/live`, { headers, signal: controller.signal });
      if (response.status === 401) {
        await this.renewSession();
      }
      if (!response.ok || !response.body) {
        throw new Error(`Live connection refused (${response.status})`);
      }
      this.connected.set(true);
      this.retryDelay = FIRST_RETRY_MS;
      await this.read(response.body);
    } catch {
      // Network error or server restart: retried below, unless the connection was stopped on purpose.
    }
    this.connected.set(false);
    if (controller.signal.aborted || this.controller !== controller) {
      return;
    }
    const delay = this.retryDelay;
    this.retryDelay = Math.min(this.retryDelay * 2, LAST_RETRY_MS);
    setTimeout(() => {
      if (this.controller === controller) {
        void this.connect();
      }
    }, delay);
  }

  /** The sign-in token has expired (a long sleep, a stopped server): renews it, or signs in again once it is over. */
  private async renewSession(): Promise<void> {
    try {
      await this.oauth.refreshToken();
    } catch (error) {
      // Only Keycloak's own refusal; when it cannot be reached, the connection is tried again later.
      if (error instanceof HttpErrorResponse && error.status === 400) {
        this.stop();
        this.oauth.initCodeFlow();
      }
      throw error;
    }
  }

  private async read(body: ReadableStream<Uint8Array>): Promise<void> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) {
        return;
      }
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let end = buffer.indexOf('\n\n');
      while (end !== -1) {
        const event = parseServerEvent(buffer.slice(0, end));
        buffer = buffer.slice(end + 2);
        if (event) {
          this.dispatch(event);
        }
        end = buffer.indexOf('\n\n');
      }
    }
  }

  private dispatch(event: ServerEvent): void {
    if (event.event === 'notification') {
      this.notifications.next(JSON.parse(event.data) as LiveNotification);
    } else if (event.event === 'chat') {
      this.chatMessages.next(JSON.parse(event.data) as LiveChatMessage);
    } else if (event.event === 'work') {
      this.work.next(JSON.parse(event.data) as LiveWork);
    }
  }
}
