import { csvCell, documentRows, planByTeacher, roundRobin, internshipSheet, missingDocuments, shareOut, yearLabel, Internship } from './internships.model';

describe('internships model', () => {
  it('shares requests out in turn between teachers', () => {
    expect(shareOut(150, 25)).toEqual(Array(25).fill(6));
    expect(shareOut(7, 3)).toEqual([3, 2, 2]);
    expect(shareOut(2, 4)).toEqual([1, 1, 0, 0]);
    expect(shareOut(5, 0)).toEqual([]);
  });

  it('names the niveau', () => {
    expect(yearLabel(1)).toBe('1re année');
    expect(yearLabel(4)).toBe('4e année');
    expect(yearLabel(null)).toBe('—');
  });

  it('puts an internship on one spreadsheet line, and quotes CSV cells that need it', () => {
    const i = {
      referenceNumber: 'STG-2026-00001',
      studentName: 'BEN ALI Sami',
      matricule: 'E-1',
      yearNumber: 2,
      nature: { fr: "Stage d'été" },
      natureCode: 'STAGE-ETE',
      campaignName: 'Été 2027',
      title: 'Réseau',
      companyName: 'Sofrecom',
      supervisor: { firstName: 'Leila', lastName: 'Haddad', position: null, email: 'l@x.tn', phone: null },
      academicSupervisorName: null,
      followUpTeacherName: 'TRABELSI Karim',
      startDate: '2027-07-01',
      endDate: '2027-08-15',
      status: 'PENDING_APPROVAL',
    } as unknown as Internship;
    const sheet = internshipSheet([i], () => 'En attente');
    expect(sheet.rows[0]).toContain('2e année');
    expect(sheet.rows[0]).toContain('Leila Haddad');
    expect(sheet.rows[0][sheet.rows[0].length - 1]).toBe('En attente');
    expect(csvCell('a;b')).toBe('"a;b"');
    expect(csvCell('dit "oui"')).toBe('"dit ""oui"""');
    expect(csvCell(null)).toBe('');
  });
});

describe('documents of an internship', () => {
  const certificate = { id: 'c', documentType: 'CERTIFICATE', fileId: 'f', createdAt: '2026-12-01T10:00:00Z' };

  it('lists the certificate as required and says what is missing', () => {
    const rows = documentRows({ requiresReport: true, requiresCertificate: true }, []);
    expect(rows.filter((r) => r.required).map((r) => r.type)).toEqual(['CERTIFICATE', 'REPORT']);
    expect(missingDocuments(rows)).toBe('l’attestation de stage et le rapport de stage');
  });

  it('has nothing missing once the required documents are there', () => {
    const rows = documentRows({ requiresReport: false, requiresCertificate: true }, [certificate]);
    expect(rows[0].document?.id).toBe('c');
    expect(missingDocuments(rows)).toBe('');
  });
});

describe('hand-out plan', () => {
  it('shares the requests in turn and groups them by teacher', () => {
    const plan = roundRobin(['a', 'b', 'c'], ['t1', 't2']);
    expect(plan).toEqual({ a: 't1', b: 't2', c: 't1' });
    expect([...planByTeacher(plan, ['t1', 't2']).entries()]).toEqual([
      ['t1', ['a', 'c']],
      ['t2', ['b']],
    ]);
  });

  it('keeps a teacher left with no request after a move', () => {
    const groups = planByTeacher({ a: 't1' }, ['t1', 't2']);
    expect(groups.get('t2')).toEqual([]);
  });
});
