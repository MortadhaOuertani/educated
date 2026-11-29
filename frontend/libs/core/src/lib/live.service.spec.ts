import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { OAuthService } from 'angular-oauth2-oidc';
import { UNITEK_CONFIG } from './config';
import { LiveService, parseServerEvent } from './live.service';

describe('live updates', () => {
  it('reads the name and data of a server event', () => {
    expect(parseServerEvent('event:chat\ndata:{"id":"m1"}')).toEqual({ event: 'chat', data: '{"id":"m1"}' });
    expect(parseServerEvent('event: notification\ndata: {"title":"Nouveau message"}')).toEqual({
      event: 'notification',
      data: '{"title":"Nouveau message"}',
    });
  });

  it('joins data spread over several lines and ignores keep-alive comments', () => {
    expect(parseServerEvent('data:a\ndata:b')).toEqual({ event: 'message', data: 'a\nb' });
    expect(parseServerEvent(':keep-alive')).toBeNull();
  });
});

describe('live connection with an expired sign-in', () => {
  async function startWith(refreshFailure: unknown) {
    const oauth = {
      getAccessToken: () => 'old',
      refreshToken: vi.fn().mockRejectedValue(refreshFailure),
      initCodeFlow: vi.fn(),
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
    TestBed.configureTestingModule({
      providers: [
        { provide: OAuthService, useValue: oauth },
        { provide: UNITEK_CONFIG, useValue: { apiUrl: '/api' } },
      ],
    });
    const live = TestBed.inject(LiveService);
    live.start();
    await new Promise((resolve) => setTimeout(resolve, 20));
    live.stop();
    vi.unstubAllGlobals();
    return oauth;
  }

  it('signs in again when Keycloak says the session is over', async () => {
    const oauth = await startWith(new HttpErrorResponse({ status: 400 }));
    expect(oauth.initCodeFlow).toHaveBeenCalledOnce();
  });

  it('does not leave the page when Keycloak cannot be reached', async () => {
    const oauth = await startWith(new HttpErrorResponse({ status: 0 }));
    expect(oauth.refreshToken).toHaveBeenCalled();
    expect(oauth.initCodeFlow).not.toHaveBeenCalled();
  });
});
