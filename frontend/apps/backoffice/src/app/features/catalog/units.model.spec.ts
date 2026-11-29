import { StudyPlan } from './catalog.model';
import { PathLevel, PathOption, unitRows, unitSubjectRows } from './units.model';

describe('units model', () => {
  const levels: PathLevel[] = [
    {
      id: 'L1',
      code: 'ING-1',
      name: { fr: 'Première année', en: null, ar: null },
      programId: 'P1',
      specializationId: null,
    },
  ];
  const programs: PathOption[] = [
    {
      id: 'P1',
      code: 'INFO',
      name: { fr: 'Informatique', en: null, ar: null },
      diplomaId: 'D1',
    },
  ];
  const plans: StudyPlan[] = [
    {
      id: 'plan',
      code: 'ING-1-S1',
      studyLevelId: 'L1',
      semesterNumber: 1,
      status: 'DRAFT',
      units: [
        {
          id: 'u1',
          code: 'UE1',
          name: { fr: 'Sciences fondamentales', en: null, ar: null },
          coefficient: 6,
          credits: null,
          subjects: [
            {
              id: 'ps1',
              subjectId: 's1',
              subjectCode: 'ALG',
              subjectName: { fr: 'Algèbre', en: null, ar: null },
              coefficient: 3,
              credits: null,
              lectureHours: 30,
              tutorialHours: 12,
              labHours: null,
              assessments: [{ assessmentType: 'EXAM', weightPercent: 100 }],
              deferred: true,
              deferredSemester: 2,
            },
          ],
        },
      ],
    },
  ];

  it('places each unit on its level, semester and path', () => {
    expect(unitRows(plans, levels, programs)[0]).toMatchObject({
      name: 'Sciences fondamentales',
      level: 'Première année',
      semester: 'Semestre 1',
      subjectCount: 1,
      programId: 'P1',
      diplomaId: 'D1',
    });
  });

  it('lists the subjects of the units with their hours, regime and deferral', () => {
    const rows = unitSubjectRows(unitRows(plans, levels, programs), { EXAM: 'Examen' });
    expect(rows[0]).toMatchObject({
      unit: 'Sciences fondamentales',
      subjectName: 'Algèbre',
      hours: 42,
      regime: 'Examen 100 %',
      deferred: true,
      deferredSemester: 'Semestre 2',
      optional: false,
    });
    // No période report set: taught in its unit's semester.
    const plain = { ...plans[0].units[0].subjects[0], deferredSemester: null };
    const notDeferred = { ...plans[0], units: [{ ...plans[0].units[0], subjects: [plain] }] };
    expect(unitSubjectRows(unitRows([notDeferred], levels, programs), {})[0].deferredSemester).toBe('Semestre 1');
  });
});
