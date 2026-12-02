import { describe, expect, it } from 'vitest';
import { rangesFromStarts, splitFilename, splitPdf, startsEvery } from '../../src/tools/pdf/split';
import { makePdf, pageWidths } from './pdf-helpers';

describe('rangesFromStarts', () => {
  it('always starts with page 0 and ends at the last page', () => {
    expect(rangesFromStarts(10, [3, 7])).toEqual([
      { start: 0, end: 2 },
      { start: 3, end: 6 },
      { start: 7, end: 9 },
    ]);
  });
  it('ignores duplicates, order and out-of-range markers', () => {
    expect(rangesFromStarts(5, [4, 2, 2, 0, 9, -1, 1.5])).toEqual([
      { start: 0, end: 1 },
      { start: 2, end: 3 },
      { start: 4, end: 4 },
    ]);
  });
  it('handles no markers and empty documents', () => {
    expect(rangesFromStarts(3, [])).toEqual([{ start: 0, end: 2 }]);
    expect(rangesFromStarts(0, [1])).toEqual([]);
  });
});

describe('startsEvery', () => {
  it('splits every n pages', () => {
    expect(startsEvery(10, 3)).toEqual([3, 6, 9]);
    expect(startsEvery(3, 1)).toEqual([1, 2]);
    expect(startsEvery(3, 0)).toEqual([1, 2]);
    expect(startsEvery(4, 10)).toEqual([]);
  });
});

describe('splitPdf', () => {
  it('writes one PDF per range', async () => {
    const parts = await splitPdf(await makePdf(5), rangesFromStarts(5, [2, 4]));
    expect(await Promise.all(parts.map(pageWidths))).toEqual([[201, 202], [203, 204], [205]]);
  });
  it('rejects bad ranges', async () => {
    await expect(splitPdf(await makePdf(2), [{ start: 1, end: 5 }])).rejects.toThrow(RangeError);
  });
});

describe('splitFilename', () => {
  it('names parts with their pages', () => {
    expect(splitFilename('report', 2, { start: 3, end: 6 })).toBe('report_part2_pages_4-7.pdf');
    expect(splitFilename('report', 1, { start: 0, end: 0 })).toBe('report_part1_pages_1.pdf');
  });
});
