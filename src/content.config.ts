import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import { z } from 'astro/zod';

const localized = z.object({ en: z.string(), ja: z.string() });

const families = defineCollection({
  loader: file('src/data/families.json'),
  schema: z.object({
    order: z.number(),
    icon: z.enum(['pdf', 'video', 'audio', 'text']),
    name: localized,
  }),
});

const tools = defineCollection({
  loader: file('src/data/tools.json'),
  schema: z.object({
    family: z.string(),
    slug: z.string(),
    order: z.number(),
    status: z.enum(['ready', 'planned']),
    /** File types the tool takes, in <input accept> syntax. */
    accept: z.string().optional(),
    /** Whether the tool takes several input files at once. */
    multiple: z.boolean().optional(),
    name: localized,
    description: localized,
  }),
});

export const collections = { families, tools };
