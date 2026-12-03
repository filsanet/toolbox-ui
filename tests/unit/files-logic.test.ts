import { describe, expect, it } from 'vitest';
import {
  ageParts,
  applyRename,
  groupResults,
  isDuplicateUpload,
  matchesAccept,
  uniqueName,
  uploadsNewestFirst,
  type StoredFileMeta,
} from '../../src/lib/files/logic';

const meta = (over: Partial<StoredFileMeta>): StoredFileMeta => ({
  id: 'x',
  name: 'a.pdf',
  type: 'application/pdf',
  size: 1,
  lastModified: 1,
  kind: 'upload',
  createdAt: 1,
  ...over,
});

describe('matchesAccept', () => {
  it('matches by extension, exact type or wildcard', () => {
    expect(matchesAccept({ name: 'A.PDF', type: '' }, 'application/pdf,.pdf')).toBe(true);
    expect(matchesAccept({ name: 'x', type: 'application/pdf' }, 'application/pdf')).toBe(true);
    expect(matchesAccept({ name: 'clip.webm', type: 'video/webm' }, 'video/*')).toBe(true);
    expect(matchesAccept({ name: 'clip.mp4', type: 'video/mp4' }, 'application/pdf,.pdf')).toBe(false);
  });
  it('accepts anything when no rule is given', () => {
    expect(matchesAccept({ name: 'x', type: '' }, undefined)).toBe(true);
  });
});

describe('isDuplicateUpload', () => {
  it('compares name, size and date of uploads only', () => {
    const list = [meta({ name: 'a.pdf', size: 5, lastModified: 9 }), meta({ name: 'b.pdf', kind: 'result' })];
    expect(isDuplicateUpload(list, { name: 'a.pdf', size: 5, lastModified: 9 })).toBe(true);
    expect(isDuplicateUpload(list, { name: 'a.pdf', size: 6, lastModified: 9 })).toBe(false);
    expect(isDuplicateUpload(list, { name: 'b.pdf', size: 1, lastModified: 1 })).toBe(false);
  });
});

describe('groupResults', () => {
  it('groups by run, newest run first', () => {
    const run1 = { id: 'r1', tool: 'PDF Split', source: 'a.pdf' };
    const run2 = { id: 'r2', tool: 'PDF Merge', source: 'b.pdf' };
    const runs = groupResults([
      meta({ id: '1', kind: 'result', run: run1, createdAt: 10 }),
      meta({ id: '2', kind: 'result', run: run1, createdAt: 10 }),
      meta({ id: '3', kind: 'result', run: run2, createdAt: 20 }),
      meta({ id: '4', kind: 'upload', createdAt: 30 }),
    ]);
    expect(runs.map((r) => [r.id, r.files.map((f) => f.id)])).toEqual([
      ['r2', ['3']],
      ['r1', ['1', '2']],
    ]);
  });
});

describe('uploadsNewestFirst', () => {
  it('lists uploads only, newest first', () => {
    const list = [meta({ id: 'old', createdAt: 1 }), meta({ id: 'r', kind: 'result' }), meta({ id: 'new', createdAt: 5 })];
    expect(uploadsNewestFirst(list).map((f) => f.id)).toEqual(['new', 'old']);
  });
});

describe('names', () => {
  it('makes names unique before the extension', () => {
    expect(uniqueName('a.pdf', ['a.pdf', 'a (2).pdf'])).toBe('a (3).pdf');
    expect(uniqueName('notes', ['notes'])).toBe('notes (2)');
    expect(uniqueName('b.pdf', ['a.pdf'])).toBe('b.pdf');
  });
  it('keeps the extension on rename and rejects empty names', () => {
    expect(applyRename('report.pdf', 'Final')).toBe('Final.pdf');
    expect(applyRename('report.pdf', 'final.PDF')).toBe('final.PDF');
    expect(applyRename('report.pdf', 'a/b')).toBe('a_b.pdf');
    expect(applyRename('report.pdf', '   ')).toBeNull();
  });
});

describe('ageParts', () => {
  it('picks the largest whole unit', () => {
    expect(ageParts(0, 30_000)).toEqual({ value: 30, unit: 'second' });
    expect(ageParts(0, 5 * 60_000)).toEqual({ value: 5, unit: 'minute' });
    expect(ageParts(0, 3 * 3_600_000)).toEqual({ value: 3, unit: 'hour' });
    expect(ageParts(0, 2 * 86_400_000)).toEqual({ value: 2, unit: 'day' });
  });
});
