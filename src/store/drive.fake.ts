// Test helper (never imported by app code): in-memory Drive with a "Paisa Route" folder behind the REST calls
// of M7-LLD §5, with error injection, plus makeDevice() for integration tests (ADR-022, DP §15.2).
import { vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';

export interface FakeFile { id: string; name: string; modifiedTime: string; body: string; parent?: string }
interface Fail { match: RegExp; status: number; reason: string; times: number }

export function fakeDrive() {
  const files = new Map<string, FakeFile>();
  const folders = new Map<string, { id: string; created: number; trashed?: boolean }>(); // oldest first
  const calls: { method: string; url: string }[] = [];
  const fails: Fail[] = [];
  let n = 0;
  const json = (status: number, v: unknown) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });
  const err = (status: number, reason: string) => json(status, { error: { code: status, errors: [{ reason }] } });

  // A "Paisa Route" folder (as if another device had made it); returns its id.
  function folder(id = 'F' + (folders.size + 1)) {
    folders.set(id, { id, created: folders.size + 1 });
    return id;
  }
  // Add a file directly (as if another device had written it); into the oldest folder unless `parent` is given.
  function put(name: string, content: unknown, id = 'f' + String(++n).padStart(4, '0'), parent?: string) {
    files.set(id, { id, name, modifiedTime: new Date().toISOString(), parent: parent ?? [...folders.keys()][0] ?? folder(), body: typeof content === 'string' ? content : JSON.stringify(content) });
    return id;
  }

  const fetch = vi.fn(async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = String(input), method = init.method ?? 'GET';
    calls.push({ method, url });
    const f = fails.find((x) => x.times > 0 && x.match.test(`${method} ${url}`));
    if (f) {
      f.times--;
      if (f.status === 0) throw new TypeError('Failed to fetch');
      return err(f.status, f.reason);
    }
    const id = /\/files\/([^?/]+)/.exec(url)?.[1];
    if (method === 'GET' && !id) {
      const q = new URL(url).searchParams.get('q') ?? '';
      if (q.includes('google-apps.folder')) return json(200, { files: [...folders.values()].filter((f) => !f.trashed).map(({ id }) => ({ id })) });
      const parent = /'([^']+)' in parents/.exec(q)?.[1];
      return json(200, { files: [...files.values()].filter((f) => f.parent === parent).map(({ id, name, modifiedTime }) => ({ id, name, modifiedTime })) });
    }
    if (method === 'POST' && !url.includes('/upload/')) return json(200, { id: folder() });
    if (method === 'POST') {
      const parts = String(init.body).split(/--[^\r\n]+/).filter((p) => p.includes('\r\n\r\n')).map((p) => p.split('\r\n\r\n')[1].trim());
      const meta = JSON.parse(parts[0]);
      return json(200, { id: put(meta.name, parts[1], undefined, meta.parents?.[0]) });
    }
    if (method === 'DELETE' && id && folders.has(id)) {
      folders.delete(id);
      for (const f of [...files.values()]) if (f.parent === id) files.delete(f.id);
      return new Response(null, { status: 204 });
    }
    const file = id ? files.get(id) : undefined;
    if (!file) return err(404, 'notFound');
    if (method === 'GET') return new Response(file.body, { status: 200 });
    if (method === 'PATCH') { file.body = String(init.body); return json(200, { id }); }
    if (method === 'DELETE') { files.delete(file.id); return new Response(null, { status: 204 }); }
    return err(400, 'badRequest');
  });

  return {
    files, folders, calls, fetch, put, folder,
    fail(match: RegExp, status: number, reason = 'backendError', times = Infinity) { fails.push({ match, status, reason, times }); },
    clearFails: () => void (fails.length = 0),
    content: (name: string) => [...files.values()].filter((f) => f.name === name).map((f) => JSON.parse(f.body)),
    count: (method: string, match: RegExp | string = '') => calls.filter((c) => c.method === method && new RegExp(match).test(c.url)).length,
  };
}

// A fresh device: its own IndexedDB factory and fresh local/sync modules, online.
export async function makeDevice(sub = '1') {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('navigator', { onLine: true });
  vi.resetModules();
  const local = await import('./local.ts');
  const sync = await import('./sync.ts');
  await local.open(sub);
  return { local, sync };
}
