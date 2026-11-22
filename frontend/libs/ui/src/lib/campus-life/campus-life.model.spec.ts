import { Survey, missingAnswer, optionsOf, reservationOf, toggleChoice } from './campus-life.model';

describe('campus life helpers', () => {
  const survey: Survey = {
    id: 's1',
    title: 'Restauration',
    description: null,
    closesAt: null,
    anonymous: true,
    answered: false,
    questions: [
      { id: 'q1', orderIndex: 1, text: 'Note', questionType: 'RATING', optionsJson: null, required: true },
      { id: 'q2', orderIndex: 2, text: 'Idées', questionType: 'TEXT', optionsJson: null, required: false },
    ],
  };

  it('reads the choices of a question and survives a broken list', () => {
    const question = { ...survey.questions[0], optionsJson: '["Oui","Non"]' };
    expect(optionsOf(question)).toEqual(['Oui', 'Non']);
    expect(optionsOf({ ...question, optionsJson: 'not json' })).toEqual([]);
  });

  it('finds the first required question left empty', () => {
    expect(missingAnswer(survey, {})?.id).toBe('q1');
    expect(missingAnswer(survey, { q1: '  ' })?.id).toBe('q1');
    expect(missingAnswer(survey, { q1: '4' })).toBeNull();
  });

  it('ticks and unticks choices of a multiple-choice answer', () => {
    expect(toggleChoice(undefined, 'TP')).toBe('TP');
    expect(toggleChoice('TP', 'Cours')).toBe('TP, Cours');
    expect(toggleChoice('TP, Cours', 'TP')).toBe('Cours');
  });

  it('finds the active reservation of a menu only', () => {
    const reservations = [
      { id: 'r1', menuId: 'm1', menuDate: '2026-11-23', mealType: 'LUNCH', status: 'CANCELLED' },
      { id: 'r2', menuId: 'm1', menuDate: '2026-11-23', mealType: 'LUNCH', status: 'RESERVED' },
    ];
    expect(reservationOf(reservations, 'm1')?.id).toBe('r2');
    expect(reservationOf(reservations, 'm2')).toBeUndefined();
  });
});
