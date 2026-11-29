import { dayLabel, groupChat } from './messages.model';

const now = new Date(2026, 10, 23, 15, 0);
const at = (day: number, hour: number, minute: number) => new Date(2026, 10, day, hour, minute).toISOString();

describe('dayLabel', () => {
  it('says today, yesterday, then the date', () => {
    expect(dayLabel(at(23, 9, 0), now)).toBe("Aujourd'hui");
    expect(dayLabel(at(22, 23, 0), now)).toBe('Hier');
    expect(dayLabel(at(17, 9, 0), now)).toBe('mardi 17 novembre');
  });
});

describe('groupChat', () => {
  it('cuts by day and stacks close messages from the same person', () => {
    const days = groupChat(
      [
        { id: '1', senderUserId: 'me', content: 'Bonjour', sentAt: at(22, 9, 0) },
        { id: '2', senderUserId: 'me', content: 'Une question', sentAt: at(22, 9, 1) },
        { id: '3', senderUserId: 't', content: 'Oui ?', sentAt: at(22, 9, 3) },
        { id: '4', senderUserId: 't', content: 'Plus tard', sentAt: at(22, 10, 0) },
        { id: '5', senderUserId: 'me', content: 'Merci', sentAt: at(23, 8, 0) },
      ],
      'me',
      now,
    );
    expect(days.map((d) => d.label)).toEqual(['Hier', "Aujourd'hui"]);
    expect(days[0].groups.map((g) => g.messages.map((m) => m.id))).toEqual([['1', '2'], ['3'], ['4']]);
    expect(days[0].groups[0].mine).toBe(true);
    expect(days[0].groups[1].mine).toBe(false);
  });
});
