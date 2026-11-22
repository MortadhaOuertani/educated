import { parseServerEvent } from './live.service';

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
