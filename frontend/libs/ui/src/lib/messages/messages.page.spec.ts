import { Subject } from 'rxjs';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UNITEK_CONFIG, SessionService, LiveService } from '@edu/core';
import { sortConversations } from './messages.model';
import { MessagesPage } from './messages.page';

describe('messages page', () => {
  it('puts the latest discussion first', () => {
    const list = [
      { id: 'a', otherUserId: 'x', otherName: 'A', lastMessageAt: '2026-11-20T10:00:00Z' },
      { id: 'b', otherUserId: 'y', otherName: 'B', lastMessageAt: null },
      { id: 'c', otherUserId: 'z', otherName: 'C', lastMessageAt: '2026-11-21T10:00:00Z' },
    ];
    expect(sortConversations(list).map((c) => c.id)).toEqual(['c', 'a', 'b']);
  });

  it('opens a discussion and shows its messages, mine on my side', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: UNITEK_CONFIG, useValue: { issuer: 'x', clientId: 'x', apiUrl: '/api', portal: 'STUDENT' } },
        { provide: SessionService, useValue: { me: signal({ userId: 'me' }) } },
        {
          provide: LiveService,
          useValue: {
            start: () => undefined,
            notifications: new Subject(),
            chatMessages: new Subject(),
            work: new Subject(),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(MessagesPage);
    fixture.detectChanges();
    const backend = TestBed.inject(HttpTestingController);
    backend
      .expectOne('/api/me/conversations')
      .flush([{ id: 'c1', otherUserId: 't1', otherName: 'TEACHER Demo', lastMessageAt: '2026-11-21T10:00:00Z' }]);
    backend.expectOne('/api/me/messages').flush([]);
    backend.expectOne('/api/me/contacts').flush([{ userId: 't1', name: 'TEACHER Demo', kind: 'TEACHER' }]);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.msg-item') as HTMLButtonElement).click();
    fixture.detectChanges();
    backend.expectOne('/api/me/conversations/c1/messages').flush([
      { id: 'm1', senderUserId: 'me', content: 'Bonjour Madame', sentAt: '2026-11-21T09:00:00Z' },
      { id: 'm2', senderUserId: 't1', content: 'Bonjour', sentAt: '2026-11-21T09:05:00Z' },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();

    const mine = fixture.nativeElement.querySelectorAll('.bubble-mine');
    expect(mine.length).toBe(1);
    expect(mine[0].textContent).toContain('Bonjour Madame');
    expect(fixture.nativeElement.querySelector('.msg-pane-head').textContent).toContain('Enseignant');
    backend.verify();
  });
});
