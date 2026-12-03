/** Pure helpers for the Files drawer (no browser APIs, unit-tested). */

export type FileKind = 'upload' | 'result';

export interface StoredFileMeta {
  id: string;
  name: string;
  type: string;
  size: number;
  /** Original lastModified of an upload; used to skip duplicates. */
  lastModified: number;
  kind: FileKind;
  createdAt: number;
  /** For results: which run produced it. */
  run?: { id: string; tool: string; source: string };
}

/** Does a file match an <input accept> string such as "application/pdf,.pdf,image/*"? */
export function matchesAccept(file: { name: string; type: string }, accept: string | undefined): boolean {
  if (!accept) return true;
  const name = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();
  return accept
    .split(',')
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean)
    .some((rule) => {
      if (rule.startsWith('.')) return name.endsWith(rule);
      if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
      return type === rule;
    });
}

/** True when an upload with the same name, size and date is already stored. */
export function isDuplicateUpload(existing: readonly StoredFileMeta[], file: { name: string; size: number; lastModified: number }): boolean {
  return existing.some((f) => f.kind === 'upload' && f.name === file.name && f.size === file.size && f.lastModified === file.lastModified);
}

export interface ResultRun<T extends StoredFileMeta = StoredFileMeta> {
  id: string;
  tool: string;
  source: string;
  createdAt: number;
  files: T[];
}

/** Group results by run, newest run first; files keep their saved order. */
export function groupResults<T extends StoredFileMeta>(files: readonly T[]): ResultRun<T>[] {
  const runs = new Map<string, ResultRun<T>>();
  for (const f of files) {
    if (f.kind !== 'result' || !f.run) continue;
    let run = runs.get(f.run.id);
    if (!run) {
      run = { id: f.run.id, tool: f.run.tool, source: f.run.source, createdAt: f.createdAt, files: [] };
      runs.set(f.run.id, run);
    }
    run.files.push(f);
    run.createdAt = Math.max(run.createdAt, f.createdAt);
  }
  return [...runs.values()].sort((a, b) => b.createdAt - a.createdAt);
}

/** Uploads, newest first. */
export function uploadsNewestFirst<T extends StoredFileMeta>(files: readonly T[]): T[] {
  return files.filter((f) => f.kind === 'upload').sort((a, b) => b.createdAt - a.createdAt);
}

/** Make a name unique among `taken` by adding " (2)", " (3)"… before the extension. */
export function uniqueName(name: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(name)) return name;
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let n = 2; ; n++) {
    const candidate = `${stem} (${n})${ext}`;
    if (!used.has(candidate)) return candidate;
  }
}

/** Keep the extension when the user renames a file without typing one. */
export function applyRename(oldName: string, input: string): string | null {
  const next = input.trim().replace(/[\\/]/g, '_');
  if (!next) return null;
  const dot = oldName.lastIndexOf('.');
  const ext = dot > 0 ? oldName.slice(dot) : '';
  return ext && !next.toLowerCase().endsWith(ext.toLowerCase()) ? next + ext : next;
}

/** Relative time in whole units, e.g. -5 minutes → { value: 5, unit: 'minute' }. */
export function ageParts(then: number, now: number): { value: number; unit: 'second' | 'minute' | 'hour' | 'day' } {
  const s = Math.max(0, Math.round((now - then) / 1000));
  if (s < 60) return { value: s, unit: 'second' };
  if (s < 3600) return { value: Math.floor(s / 60), unit: 'minute' };
  if (s < 86400) return { value: Math.floor(s / 3600), unit: 'hour' };
  return { value: Math.floor(s / 86400), unit: 'day' };
}
