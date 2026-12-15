// M7 Drive REST v3 client (M7-LLD §5). Only store/sync.ts calls it (L3); files live in a visible "Paisa Route" folder in My Drive (drive.file scope; supersedes ADR-001).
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

const FOLDER = 'Paisa Route', FOLDER_MIME = 'application/vnd.google-apps.folder';
const q = (s: string) => encodeURIComponent(s);

// Read-only: ids of the folders this app created, oldest first (drive.file only shows the app's own).
async function folderIds(token: string): Promise<string[]> {
  const res = await call(token, `${API}?q=${q(`mimeType='${FOLDER_MIME}' and name='${FOLDER}' and trashed=false`)}&orderBy=createdTime&fields=files(id,createdTime)`);
  return ((await res.json()).files ?? []).map((f: { id: string }) => f.id);
}

// Created only just before the first upload, so a user who never saves anything leaves no empty folder.
async function ensureFolder(token: string): Promise<string> {
  const [id] = await folderIds(token);
  if (id) return id;
  const res = await call(token, `${API}?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FOLDER, mimeType: FOLDER_MIME }) });
  return (await res.json()).id;
}

// Files of every matching folder (racing devices may each have made one); empty when there is none.
// shortcut: one page per folder (Drive's default 100 files); the app writes one meta file plus one file per year, so upgrade if that ever nears 100.
export async function list(token: string): Promise<{ id: string; name: string; modifiedTime: string }[]> {
  const out = [];
  for (const id of await folderIds(token)) {
    const res = await call(token, `${API}?q=${q(`'${id}' in parents and trashed=false`)}&fields=files(id,name,modifiedTime)`);
    out.push(...((await res.json()).files ?? []));
  }
  return out;
}

// A corrupt file must never be treated as empty (it would be overwritten): map to 5xx (M7-LLD §6.8).
export async function download(token: string, id: string): Promise<unknown> {
  const text = await (await call(token, `${API}/${id}?alt=media`)).text();
  try { return JSON.parse(text); } catch { throw new DriveError(500, 'invalidJson'); }
}

export async function create(token: string, name: string, json: unknown): Promise<{ id: string }> {
  const b = 'paisaflow' + crypto.randomUUID();
  const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [await ensureFolder(token)] })}\r\n`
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

// Delete my data: the folder and everything in it (a 404 counts as removed).
export async function removeFolders(token: string): Promise<void> {
  for (const id of await folderIds(token)) await remove(token, id).catch((e) => { if (!(e instanceof DriveError && e.status === 404)) throw e; });
}
