import { describe, expect, it, vi } from 'vitest';
import { FileStore, memoryBackend, newId, toFile, type StoredFile } from '../../src/lib/files/store';

const record = (over: Partial<StoredFile> = {}): StoredFile => ({
  id: newId(),
  name: 'a.pdf',
  type: 'application/pdf',
  size: 3,
  lastModified: 1,
  kind: 'upload',
  createdAt: Date.now(),
  blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'application/pdf' }),
  ...over,
});

describe('FileStore', () => {
  it('adds, renames, removes and clears, notifying listeners', async () => {
    const store = new FileStore(memoryBackend());
    const changed = vi.fn();
    store.onChange(changed);
    const a = record();
    await store.add([a, record({ name: 'b.pdf' })]);
    expect((await store.list()).map((f) => f.name).sort()).toEqual(['a.pdf', 'b.pdf']);
    await store.update(a.id, { name: 'renamed.pdf' });
    expect((await store.get(a.id))?.name).toBe('renamed.pdf');
    await store.remove(a.id);
    expect(await store.list()).toHaveLength(1);
    await store.clear();
    expect(await store.list()).toHaveLength(0);
    expect(changed).toHaveBeenCalledTimes(4);
  });

  it('turns records back into Files', async () => {
    const file = toFile(record({ name: 'x.pdf', lastModified: 42 }));
    expect(file.name).toBe('x.pdf');
    expect(file.lastModified).toBe(42);
    expect([...new Uint8Array(await file.arrayBuffer())]).toEqual([1, 2, 3]);
  });
});
