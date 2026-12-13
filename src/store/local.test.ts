// M7 local store tests: fake-indexeddb, Map-backed localStorage, today fixed at 2026-12-13.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

type Local = typeof import('./local.ts');
let local: Local;
const NOW = new Date(2026, 11, 13, 12, 0, 0).getTime();

function memStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k), clear: () => m.clear() };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  vi.setSystemTime(NOW);
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('localStorage', memStorage());
  vi.resetModules();
  local = await import('./local.ts');
});
afterEach(() => { local.close(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('boot pointer', () => {
  it('Review Focus 5: corrupt boot → defaults', () => {
    localStorage.setItem('paisaflow-boot', '{');
    expect(local.getBoot()).toEqual({ sub: null, lang: 'en', theme: 'auto' });
  });

  it('setBoot merges; clearBootSub keeps lang, theme (WF-07)', () => {
    local.setBoot({ sub: '1', lang: 'ml' });
    local.setBoot({ theme: 'dark' });
    expect(local.getBoot()).toEqual({ sub: '1', lang: 'ml', theme: 'dark' });
    local.clearBootSub();
    expect(local.getBoot()).toEqual({ sub: null, lang: 'ml', theme: 'dark' });
    expect(Object.keys(JSON.parse(localStorage.getItem('paisaflow-boot')!))).toEqual(['sub', 'lang', 'theme']);
  });
});

describe('per-account database', () => {
  it('first open creates device /^d-[0-9a-f]{8}$/ and keeps it after reopen', async () => {
    await local.open('A');
    const d = local.getDevice();
    expect(d.deviceId).toMatch(/^d-[0-9a-f]{8}$/);
    expect(d).toMatchObject({ sub: 'A', fileIds: {}, lastSync: {}, lastPull: 0, lastSeen: 0 });
    expect(local.getMeta()).toBeNull();
    local.close();
    await local.open('A');
    expect(local.getDevice().deviceId).toBe(d.deviceId);
  });

  it('TC-M7-035 / TC-M7-N07 open(A), open(B): paisaflow-A and paisaflow-B, A data not visible in B', async () => {
    await local.open('A');
    await local.saveDevice({ fileIds: { 'paisaflow-meta.json': 'x1' } });
    const a = local.getDevice().deviceId;
    await local.open('B');
    expect(local.getDevice().fileIds).toEqual({});
    expect(local.getDevice().deviceId).not.toBe(a);
    const names = (await indexedDB.databases()).map((d) => d.name).sort();
    expect(names).toEqual(['paisaflow-A', 'paisaflow-B']);
    await local.open('A');
    expect(local.getDevice().fileIds).toEqual({ 'paisaflow-meta.json': 'x1' });
  });

  it('TC-M7-039 (local) other connection deletes db → versionchange emitted, connection closed', async () => {
    await local.open('A');
    const fn = vi.fn();
    local.on('versionchange', fn);
    await new Promise<void>((res, rej) => {
      const r = indexedDB.deleteDatabase('paisaflow-A');
      r.onsuccess = () => res();
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('blocked'));
    });
    expect(fn).toHaveBeenCalledOnce();
    expect(local.getMeta()).toBeNull();
  });

  it('TC-M7-040 destroy with a blocking connection resolves ≤ 3 s', async () => {
    await new Promise<void>((res) => { const r = indexedDB.open('paisaflow-Z', 1); r.onsuccess = () => res(); }); // other tab, no onversionchange
    const p = local.destroy('Z');
    for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)); // let onblocked fire
    await vi.advanceTimersByTimeAsync(3000);
    await expect(p).resolves.toBeUndefined();
  });
});
