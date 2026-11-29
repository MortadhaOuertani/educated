import { PlanSubject, hoursFor, totalHours } from './catalog.model';

const subject: PlanSubject = {
  id: 's',
  subjectId: 'x',
  subjectCode: 'BD',
  subjectName: { fr: 'Bases de données', en: null, ar: null },
  coefficient: 2,
  credits: 3,
  lectureHours: 21,
  tutorialHours: 10.5,
  labHours: 14,
  projectHours: null,
  assessments: [],
};

describe('hour volume of a plan subject', () => {
  it('adds up cours, TD, TP and projet', () => {
    expect(totalHours(subject)).toBe(45.5);
  });

  it('gives the hours of the type taught', () => {
    expect(hoursFor(subject, 'LECTURE')).toBe(21);
    expect(hoursFor(subject, 'TUTORIAL')).toBe(10.5);
    expect(hoursFor(subject, 'LAB')).toBe(14);
    expect(hoursFor(subject, 'PROJECT')).toBeNull();
  });
});
