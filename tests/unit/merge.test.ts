import { describe, expect, it } from 'vitest';
import { mergePdfs, moveItem } from '../../src/tools/pdf/merge';
import { makePdf, pageWidths } from './pdf-helpers';

describe('mergePdfs', () => {
  it('joins files in order', async () => {
    const merged = await mergePdfs([await makePdf(2, 100), await makePdf(1, 300), await makePdf(2, 500)]);
    expect(await pageWidths(merged)).toEqual([101, 102, 301, 501, 502]);
  });
  it('rejects an empty list', async () => {
    await expect(mergePdfs([])).rejects.toThrow(/No files/);
  });
});

describe('moveItem', () => {
  it('moves up and down without mutating', () => {
    const list = ['a', 'b', 'c'];
    expect(moveItem(list, 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(list, 0, 1)).toEqual(['b', 'a', 'c']);
    expect(list).toEqual(['a', 'b', 'c']);
  });
  it('clamps at the ends', () => {
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 1, 5)).toEqual(['a', 'b']);
  });
});
