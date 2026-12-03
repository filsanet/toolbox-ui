import type { Locale } from '../i18n/ui';

export type FamilyIcon = 'pdf' | 'video' | 'audio' | 'text';
type Localized = Record<Locale, string>;

export interface FamilyData {
  id: string;
  order: number;
  icon: FamilyIcon;
  name: Localized;
}

export interface ToolData {
  id: string;
  family: string;
  slug: string;
  order: number;
  status: 'ready' | 'planned';
  accept?: string;
  multiple?: boolean;
  name: Localized;
  description: Localized;
}

export interface FamilyWithTools extends FamilyData {
  tools: ToolData[];
}

/** Group tools under their families, both sorted by `order`. Unknown families throw. */
export function groupTools(families: FamilyData[], tools: ToolData[]): FamilyWithTools[] {
  const byId = new Map(families.map((f) => [f.id, { ...f, tools: [] as ToolData[] }]));
  for (const tool of tools) {
    const family = byId.get(tool.family);
    if (!family) throw new Error(`Tool "${tool.id}" refers to unknown family "${tool.family}"`);
    family.tools.push(tool);
  }
  return [...byId.values()]
    .sort((a, b) => a.order - b.order)
    .map((f) => ({ ...f, tools: f.tools.sort((a, b) => a.order - b.order) }));
}

/** Path of a tool page, relative to the site base, e.g. "ja/pdf/save-pages/". */
export function toolPath(lang: Locale, tool: Pick<ToolData, 'family' | 'slug'>): string {
  return `${lang}/${tool.family}/${tool.slug}/`;
}
