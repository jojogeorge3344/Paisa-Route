// M7 Drive REST v3 client (M7-LLD §5). Only store/sync.ts calls it (L3); files live in appDataFolder (ADR-001).
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

export class DriveError extends Error {
  status: number;
  reason: string;
  constructor(status: number, reason: string) {
    super(`Drive ${status} ${reason}`);
    this.status = status;
    this.reason = reason;
  }
}

async function call(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: 'Bearer ' + token } });
  } catch {
    throw new DriveError(0, 'network');
  }
  if (!res.ok) {
    let reason = res.status === 401 ? 'authError' : 'http';
    try { reason = (await res.json()).error.errors[0].reason ?? reason; } catch { /* no JSON body */ }
    throw new DriveError(res.status, reason);
  }
  return res;
}

export async function list(token: string): Promise<{ id: string; name: string; modifiedTime: string }[]> {
  const res = await call(token, `${API}?spaces=appDataFolder&fields=files(id,name,modifiedTime)`);
  return (await res.json()).files ?? [];
}

// A corrupt file must never be treated as empty (it would be overwritten): map to 5xx (M7-LLD §6.8).
export async function download(token: string, id: string): Promise<unknown> {
  const text = await (await call(token, `${API}/${id}?alt=media`)).text();
  try { return JSON.parse(text); } catch { throw new DriveError(500, 'invalidJson'); }
}

export async function create(token: string, name: string, json: unknown): Promise<{ id: string }> {
  const b = 'paisaflow' + crypto.randomUUID();
  const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: ['appDataFolder'] })}\r\n`
    + `--${b}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(json)}\r\n--${b}--`;
  const res = await call(token, `${UPLOAD}?uploadType=multipart`,
    { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body });
  return { id: (await res.json()).id };
}

export async function update(token: string, id: string, json: unknown): Promise<void> {
  await call(token, `${UPLOAD}/${id}?uploadType=media`,
    { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json) });
}

export async function remove(token: string, id: string): Promise<void> {
  await call(token, `${API}/${id}`, { method: 'DELETE' });
}
