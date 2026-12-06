import { documentsToUpload } from './internship.model';

describe('documentsToUpload', () => {
  it('lists the report and the certificate a kind asks for, and which are uploaded', () => {
    const docs = documentsToUpload({ requiresReport: true, requiresCertificate: true }, [{ documentType: 'REPORT' }]);
    expect(docs.map((d) => [d.type, d.uploaded])).toEqual([
      ['REPORT', true],
      ['CERTIFICATE', false],
    ]);
  });

  it('asks only for the certificate when the kind has no report', () => {
    expect(documentsToUpload({ requiresReport: false, requiresCertificate: true }, []).map((d) => d.type)).toEqual([
      'CERTIFICATE',
    ]);
    expect(documentsToUpload(null, [])).toEqual([]);
  });
});
