// M7 Drive REST client: request shapes and error mapping against the fake Drive.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fakeDrive } from './drive.fake.ts';
import { list, download, create, update, remove, removeFolders, DriveError } from './drive.ts';

let drive: ReturnType<typeof fakeDrive>;
beforeEach(() => { drive = fakeDrive(); vi.stubGlobal('fetch', drive.fetch); });

describe('drive.ts', () => {
  it('list looks the folder up read-only, then GETs its children with "Bearer tok"', async () => {
    drive.put('paisaflow-meta.json', { schema: 1 });
    expect((await list('tok')).map((f) => f.name)).toEqual(['paisaflow-meta.json']);
    const [u0, init] = drive.fetch.mock.calls[0];
    const q0 = new URL(String(u0)).searchParams;
    expect(q0.get('q')).toBe("mimeType='application/vnd.google-apps.folder' and name='Paisa Route' and trashed=false");
    expect(q0.get('orderBy')).toBe('createdTime');
    expect((init!.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    const q1 = new URL(String(drive.fetch.mock.calls[1][0])).searchParams;
    expect(q1.get('q')).toBe("'F1' in parents and trashed=false");
    expect(q1.get('fields')).toBe('files(id,name,modifiedTime)');
  });

  it('list with no folder returns [] and creates nothing', async () => {
    expect(await list('tok')).toEqual([]);
    expect(drive.count('POST')).toBe(0);
    expect(drive.folders.size).toBe(0);
  });

  it('list reads the files of every folder (racing devices)', async () => {
    const f1 = drive.folder(), f2 = drive.folder();
    drive.put('a.json', {}, undefined, f1);
    drive.put('b.json', {}, undefined, f2);
    expect((await list('tok')).map((f) => f.name).sort()).toEqual(['a.json', 'b.json']);
  });

  it('TC-M7-104 create makes the folder once, then POSTs multipart with it as parent', async () => {
    const { id } = await create('tok', 'paisaflow-meta.json', { schema: 1 });
    await create('tok', 'paisaflow-entries-2026.json', { schema: 1 });
    expect(drive.folders.size).toBe(1);
    const post = drive.fetch.mock.calls.find(([u]) => String(u).includes('/upload/'))!;
    expect(post[0]).toBe('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart');
    expect(post[1]!.method).toBe('POST');
    expect((post[1]!.headers as Record<string, string>)['Content-Type']).toMatch(/^multipart\/related; boundary=/);
    expect(String(post[1]!.body)).toContain('{"name":"paisaflow-meta.json","parents":["F1"]}');
    expect(await download('tok', id)).toEqual({ schema: 1 });
  });

  it('create uses the oldest folder when two exist', async () => {
    drive.folder(); drive.folder();
    const { id } = await create('tok', 'x.json', {});
    expect(drive.files.get(id)!.parent).toBe('F1');
  });

  it('removeFolders deletes the folder and what is in it; a 404 counts as removed', async () => {
    drive.put('a.json', {});
    await removeFolders('tok');
    expect(drive.folders.size).toBe(0);
    expect(drive.files.size).toBe(0);
    await expect(removeFolders('tok')).resolves.toBeUndefined();
  });

  it('update PATCHes media; remove DELETEs', async () => {
    const id = drive.put('x.json', { a: 1 });
    await update('tok', id, { a: 2 });
    expect(drive.fetch.mock.calls[0][0]).toBe(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`);
    expect(await download('tok', id)).toEqual({ a: 2 });
    await remove('tok', id);
    expect(drive.fetch.mock.calls[2][0]).toBe(`https://www.googleapis.com/drive/v3/files/${id}`);
    expect(drive.files.size).toBe(0);
  });

  it('403 → DriveError(403, "storageQuotaExceeded")', async () => {
    drive.fail(/PATCH/, 403, 'storageQuotaExceeded');
    await expect(update('tok', 'x', {})).rejects.toMatchObject({ status: 403, reason: 'storageQuotaExceeded' });
  });

  it('fetch TypeError → DriveError(0, "network")', async () => {
    drive.fail(/GET/, 0);
    const e = await list('tok').catch((x) => x);
    expect(e).toBeInstanceOf(DriveError);
    expect(e).toMatchObject({ status: 0, reason: 'network' });
  });

  it('Review Focus 1: invalid JSON → DriveError(500)', async () => {
    const id = drive.put('paisaflow-meta.json', '{"sch');
    await expect(download('tok', id)).rejects.toMatchObject({ status: 500, reason: 'invalidJson' });
  });

  it('404 → DriveError(404)', async () => {
    await expect(download('tok', 'nope')).rejects.toMatchObject({ status: 404 });
  });
});
