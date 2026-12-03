import {
  addDays,
  daysBetween,
  fileInfo,
  fileTone,
  periodProgress,
  reachBreakdown,
  shortDay,
  sizeText,
  stateFor,
  youtubeId,
} from './mail.model';

describe('mail model', () => {
  it('counts days and moves dates across months', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(daysBetween('2026-12-02', '2026-12-05')).toBe(3);
    expect(shortDay('2026-12-01')).toBe('1er déc.');
    expect(shortDay('2027-01-05', 2026)).toBe('5 janv. 2027');
  });

  it('tells programmée, en ligne and expirée apart from the dates', () => {
    expect(stateFor('2026-12-03', '2026-12-10', '2026-12-02')).toBe('SCHEDULED');
    expect(stateFor('2026-12-02', '2026-12-10', '2026-12-02')).toBe('LIVE');
    expect(stateFor('2026-11-01', '2026-12-01', '2026-12-02')).toBe('EXPIRED');
  });

  it('says how far an actualité is in its period', () => {
    const live = { startDate: '2026-12-01', endDate: '2026-12-10', state: 'LIVE' as const };
    expect(periodProgress(live, '2026-12-05')).toEqual({ pct: 50, text: 'Encore 5 jours' });
    expect(periodProgress(live, '2026-12-10').text).toBe('Dernier jour');
    expect(periodProgress({ ...live, state: 'SCHEDULED' }, '2026-11-30').text).toBe('Commence demain');
    expect(periodProgress({ ...live, state: 'EXPIRED' }, '2026-12-13').text).toBe('Terminée il y a 3 jours');
  });

  it('recognises YouTube links only', () => {
    expect(youtubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://vimeo.com/123456')).toBeNull();
  });

  it('describes files and sizes', () => {
    expect(fileInfo({ name: 'cours.pdf', contentType: 'application/pdf' })).toEqual({ kind: 'file', tag: 'PDF', label: 'PDF' });
    expect(fileInfo({ name: 'clip.mp4', contentType: 'video/mp4' }).label).toBe('Vidéo MP4');
    expect(fileTone({ name: 'notes.xlsx', contentType: 'application/vnd.ms-excel' })).toBe('mx-ft-xls');
    expect(sizeText(1_258_291)).toBe('1,2 Mo');
    expect(sizeText(2048)).toBe('2 Ko');
  });

  it('breaks the reach down by kind of person', () => {
    expect(reachBreakdown({ total: 37, staff: 0, teachers: 1, students: 36, duplicates: 0 })).toBe('1 enseignant · 36 étudiants');
  });
});
