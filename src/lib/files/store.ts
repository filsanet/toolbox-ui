import type { StoredFileMeta } from './logic';

/** A stored file: metadata plus its bytes. */
export interface StoredFile extends StoredFileMeta {
  blob: Blob;
}

/** Storage backend. IndexedDB in browsers; an in-memory map in tests or when IDB is unavailable. */
export interface FileBackend {
  all(): Promise<StoredFile[]>;
  put(file: StoredFile): Promise<void>;
  delete(id: string): Promise<void>;
  clear(): Promise<void>;
}

export function memoryBackend(): FileBackend {
  const map = new Map<string, StoredFile>();
  return {
    all: async () => [...map.values()],
    put: async (f) => void map.set(f.id, f),
    delete: async (id) => void map.delete(id),
    clear: async () => map.clear(),
  };
}

const DB_NAME = 'tb-files';
const STORE = 'files';

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function indexedDbBackend(): FileBackend {
  let dbPromise: Promise<IDBDatabase> | null = null;
  const db = () =>
    (dbPromise ??= new Promise((resolve, reject) => {
      const open = indexedDB.open(DB_NAME, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: 'id' });
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    }));
  const tx = async (mode: IDBTransactionMode) => (await db()).transaction(STORE, mode).objectStore(STORE);
  return {
    all: async () => request((await tx('readonly')).getAll() as IDBRequest<StoredFile[]>),
    put: async (f) => void (await request((await tx('readwrite')).put(f))),
    delete: async (id) => void (await request((await tx('readwrite')).delete(id))),
    clear: async () => void (await request((await tx('readwrite')).clear())),
  };
}

let idCounter = 0;
export const newId = () => `${Date.now().toString(36)}-${(idCounter++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * The file library shared by every tool page. Change notifications reach this
 * page through `onChange` and other open tabs through a BroadcastChannel.
 */
export class FileStore {
  private listeners = new Set<() => void>();
  private channel: BroadcastChannel | null = null;

  constructor(private backend: FileBackend) {
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel('tb-files');
      this.channel.onmessage = () => this.emit(false);
    }
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(broadcast = true) {
    for (const fn of this.listeners) fn();
    if (broadcast) this.channel?.postMessage('changed');
  }

  async list(): Promise<StoredFile[]> {
    return this.backend.all();
  }

  async get(id: string): Promise<StoredFile | undefined> {
    return (await this.backend.all()).find((f) => f.id === id);
  }

  async add(files: StoredFile[]): Promise<void> {
    for (const f of files) await this.backend.put(f);
    if (files.length) this.emit();
  }

  async update(id: string, patch: Partial<Omit<StoredFile, 'id'>>): Promise<void> {
    const current = await this.get(id);
    if (!current) return;
    await this.backend.put({ ...current, ...patch });
    this.emit();
  }

  async remove(id: string): Promise<void> {
    await this.backend.delete(id);
    this.emit();
  }

  async clear(): Promise<void> {
    await this.backend.clear();
    this.emit();
  }
}

/** Turn a stored record back into a File a tool can read. */
export function toFile(f: StoredFile): File {
  return new File([f.blob], f.name, { type: f.type, lastModified: f.lastModified });
}
