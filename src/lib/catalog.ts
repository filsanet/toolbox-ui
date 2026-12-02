import { getCollection } from 'astro:content';
import { groupTools, type FamilyData, type ToolData } from './tools';

/** Load the tool catalogue from the content collections. */
export async function loadCatalog() {
  const families: FamilyData[] = (await getCollection('families')).map((e) => ({ id: e.id, ...e.data }));
  const tools: ToolData[] = (await getCollection('tools')).map((e) => ({ id: e.id, ...e.data }));
  return groupTools(families, tools);
}
