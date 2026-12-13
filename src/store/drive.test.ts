// M7 Drive REST client: request shapes and error mapping against the fake Drive.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fakeDrive } from './drive.fake.ts';
import { list, download, create, update, remove, DriveError } from './drive.ts';

let drive: ReturnType<typeof fakeDrive>;
beforeEach(() => { drive = fakeDrive(); vi.stubGlobal('fetch', drive.fetch); });

describe('drive.ts', () => {
  it('list GETs …/drive/v3/files?spaces=appDataFolder&fields=files(id,name,modifiedTime) with "Bearer tok"', async () => {
    drive.put('paisaflow-meta.json', { schema: 1 });
    expect((await list('tok')).map((f) => f.name)).toEqual(['paisaflow-meta.json']);
    const [url, init] = drive.fetch.mock.calls[0];
    expect(url).toBe('https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,name,modifiedTime)');
    expect((init!.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });

  it('TC-M7-104 create POSTs multipart with parents ["appDataFolder"]', async () => {
    const { id } = await create('tok', 'paisaflow-meta.json', { schema: 1 });
    const [url, init] = drive.fetch.mock.calls[0];
    expect(url).toBe('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart');
    expect(init!.method).toBe('POST');
    expect((init!.headers as Record<string, string>)['Content-Type']).toMatch(/^multipart\/related; boundary=/);
    expect(String(init!.body)).toContain('{"name":"paisaflow-meta.json","parents":["appDataFolder"]}');
    expect(await download('tok', id)).toEqual({ schema: 1 });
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
