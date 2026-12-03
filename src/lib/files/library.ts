/**
 * The page-wide file library: one FileStore per page, the "save a tool's
 * output to Results" entry point tools call, and small browser helpers.
 */
import { uniqueName } from './logic';
import { FileStore, indexedDbBackend, memoryBackend, newId, type FileBackend, type StoredFile } from './store';

/** Event dispatched on document after a tool saved outputs to Results. */
export const RESULTS_EVENT = 'tb:results-saved';
export interface ResultsSavedDetail {
  runId: string;
  tool: string;
  source: string;
  ids: string[];
}

/**
 * Files the drawer handed to a tool. They are already stored, so the
 * upload listener skips them.
 */
export const fromLibrary = new WeakSet<File>();

/** Use IndexedDB, but fall back to memory if it fails (e.g. some private windows). */
function resilientBackend(): FileBackend {
  const memory = memoryBackend();
  if (typeof indexedDB === 'undefined') return memory;
  let active: FileBackend = indexedDbBackend();
  const guard =
    <A extends unknown[], R>(op: (b: FileBackend, ...args: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      try {
        return await op(active, ...args);
      } catch (err) {
        if (active === memory) throw err;
        console.warn('IndexedDB unavailable; files will last only for this page.', err);
        active = memory;
        return op(active, ...args);
      }
    };
  return {
    all: guard((b) => b.all()),
    put: guard((b, f: StoredFile) => b.put(f)),
    delete: guard((b, id: string) => b.delete(id)),
    clear: guard((b) => b.clear()),
  };
}

let store: FileStore | null = null;
export const library = (): FileStore => (store ??= new FileStore(resilientBackend()));

export interface ToolOutput {
  name: string;
  bytes: Uint8Array;
  type?: string;
}

/**
 * Save what a tool made to Results. The Files drawer shows a toast with
 * Download and Show buttons.
 */
export async function saveResults(run: { tool: string; source: string }, outputs: ToolOutput[]): Promise<StoredFile[]> {
  const runId = newId();
  const now = Date.now();
  const taken: string[] = [];
  const files: StoredFile[] = outputs.map((o, i) => {
    const name = uniqueName(o.name, taken);
    taken.push(name);
    const type = o.type ?? 'application/pdf';
    return {
      id: newId(),
      name,
      type,
      size: o.bytes.length,
      lastModified: now,
      kind: 'result',
      // Keep the given order within a run.
      createdAt: now + i,
      run: { id: runId, ...run },
      blob: new Blob([o.bytes as BlobPart], { type }),
    };
  });
  await library().add(files);
  const detail: ResultsSavedDetail = { runId, ...run, ids: files.map((f) => f.id) };
  document.dispatchEvent(new CustomEvent(RESULTS_EVENT, { detail }));
  return files;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
