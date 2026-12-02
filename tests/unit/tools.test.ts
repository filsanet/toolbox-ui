import { describe, expect, it } from 'vitest';
import families from '../../src/data/families.json';
import tools from '../../src/data/tools.json';
import { groupTools, toolPath, type FamilyData, type ToolData } from '../../src/lib/tools';

const catalog = groupTools(families as FamilyData[], tools as ToolData[]);

describe('tool catalogue data', () => {
  it('lists the families in order', () => {
    expect(catalog.map((f) => f.id)).toEqual(['pdf', 'video', 'audio', 'text']);
  });
  it('sorts tools inside each family', () => {
    expect(catalog[0].tools.map((t) => t.slug)).toEqual(['ocr', 'save-pages', 'split', 'merge', 'compress']);
  });
  it('has unique ids and unique slugs per family', () => {
    const ids = tools.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of catalog) {
      const slugs = f.tools.map((t) => t.slug);
      expect(new Set(slugs).size).toBe(slugs.length);
    }
  });
  it('has English and Japanese text for everything', () => {
    for (const t of tools) {
      for (const field of [t.name, t.description]) {
        expect(field.en.trim()).not.toBe('');
        expect(field.ja.trim()).not.toBe('');
      }
    }
  });
});

describe('groupTools', () => {
  it('rejects a tool with an unknown family', () => {
    const bad = [{ ...(tools[0] as ToolData), family: 'nope' }];
    expect(() => groupTools(families as FamilyData[], bad)).toThrow(/unknown family/);
  });
});

describe('toolPath', () => {
  it('builds localized paths', () => {
    expect(toolPath('ja', { family: 'pdf', slug: 'save-pages' })).toBe('ja/pdf/save-pages/');
  });
});
