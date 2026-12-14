// @vitest-environment jsdom
// M5 S7 view logic (M5-LLD §6, Test-Spec TC-M5-1xx). Fake store, sync and exporters; today = 2026-12-13.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import Reports, { defaultParams, loadReportData, saveFile, exportReport } from './Reports.svelte';
import { periodFor, type Model, type ReportParams } from '../domain/reports.ts';
import { MM, T, W, Y, M } from '../domain/reports.fixture.ts';

const local = vi.hoisted(() => ({ entriesBetween: vi.fn(() => [] as unknown[]), knownYears: vi.fn(() => [2026]), dataVersion: vi.fn(() => 1),
  getMeta: vi.fn((): unknown => ({ types: [], categories: [], fixed: [], budgets: [] })),
  getDevice: vi.fn(() => ({ sub: 's1', fileIds: {} as Record<string, string>, lastSync: {} as Record<string, number> })),
  putPrefs: vi.fn(), setBoot: vi.fn() }));
const ensureYears = vi.hoisted(() => vi.fn());
const make = vi.hoisted(() => ({ makePdf: vi.fn(), makeXlsx: vi.fn() }));
const drawn = vi.hoisted(() => [] as ((c: unknown) => void)[]);
vi.mock('../store/local.ts', () => local);
vi.mock('../store/sync.ts', () => ({ ensureYears, on: () => () => {} }));
vi.mock('../ui/chart.ts', () => ({ cssv: () => '', chart: () => new Promise((r) => drawn.push(r)) }));
vi.mock('../main.ts', () => ({ onRender: () => () => {} }));
vi.mock('../export/pdf.ts', () => ({ makePdf: make.makePdf }));
vi.mock('../export/excel.ts', () => ({ makeXlsx: make.makeXlsx }));

let sub = 0;
beforeEach(() => {
  vi.clearAllMocks();
  sub++; // the failed-year memory is per account
  local.getDevice.mockReturnValue({ sub: 's' + sub, fileIds: {}, lastSync: {} });
  local.knownYears.mockReturnValue([2026]);
  ensureYears.mockResolvedValue({ ok: true, missing: [], reason: null });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const load = (p: ReportParams, retry = true) => loadReportData(p, T, retry);

describe('loading report data', () => {
  it('TC-M5-101 an older year is asked for and the period is read', async () => {
    local.knownYears.mockReturnValue([2024, 2026]);
    const got = load(Y(2024));
    await got.later;
    expect(ensureYears).toHaveBeenCalledWith([2024]);
    expect(local.entriesBetween).toHaveBeenCalledWith('2024-01-01', '2024-12-31');
    expect(got.data).toMatchObject({ version: 1, sub: 's' + sub });
  });
  it('TC-M5-101 local data is returned before the download ends, then read again', async () => {
    let done!: (r: unknown) => void;
    ensureYears.mockReturnValue(new Promise((r) => (done = r)));
    local.entriesBetween.mockReturnValueOnce(['local']).mockReturnValueOnce(['downloaded']);
    const got = load(Y(2024));
    expect(got.data.entries).toEqual(['local']);
    done({ ok: true, missing: [] });
    expect((await got.later).data.entries).toEqual(['downloaded']);
  });
  it('TC-M5-N11 TC-M5-102 a year that cannot be downloaded is reported and not asked again until the settings change', async () => {
    ensureYears.mockResolvedValue({ ok: false, missing: [2025], reason: 'offline' });
    expect((await load(MM('2025-11', '2026-01')).later).missing).toEqual([2025]);
    ensureYears.mockClear();
    const again = load(MM('2025-11', '2026-01'), false); // a re-render
    expect(again.missing).toEqual([2025]);
    expect((await again.later).missing).toEqual([2025]);
    expect(ensureYears).not.toHaveBeenCalled();
    await load(MM('2025-11', '2026-01')).later;
    expect(ensureYears).toHaveBeenCalledWith([2025]);
  });
  it('TC-M5-102 the current year is left to sync unless its file is on Drive and never arrived', async () => {
    await load(M('2026-12')).later;
    expect(ensureYears).not.toHaveBeenCalled();
    local.getDevice.mockReturnValue({ sub: 's' + sub, fileIds: { 'paisaflow-entries-2026.json': 'f1' }, lastSync: {} });
    await load(M('2026-12')).later;
    expect(ensureYears).toHaveBeenCalledWith([2026]);
  });
  it('TC-M5-102 an unknown future year raises no note', async () => {
    expect((await load(W('2026-12-31')).later).missing).toEqual([]);
  });
  it('TC-M5-103 default settings (FRD §8.1)', () => {
    const d = defaultParams(T);
    expect(d).toEqual({ type: 'monthly', ym: '2026-12', wk: T, from: '2026-10-01', to: T, fromYm: '2026-10', toYm: '2026-12', year: 2026, catId: 'all', tx: true });
    expect(defaultParams('2026-01-15').from).toBe('2025-11-01');
    expect(periodFor(d, T).to).toBe('2026-12-31');
  });
});

const blob = new Blob(['x']);
const rejects = (name: string) => vi.fn(() => Promise.reject(Object.assign(new Error('x'), { name })));
const picker = (fn = vi.fn(async () => ({ createWritable: async () => ({ write: vi.fn(), close: vi.fn() }) }))) => {
  vi.stubGlobal('window', { showSaveFilePicker: fn });
  return fn;
};
const model = {} as Model, ctx = { lang: 'en', cur: '₹', profileName: 'Asha', today: T };

describe('saving and messages', () => {
  it('TC-M5-P08 TC-M5-105 the save dialog gets the file name', async () => {
    const pick = picker();
    expect(await saveFile('a.pdf', blob, 'pdf')).toBe('PDF saved.');
    expect(pick).toHaveBeenCalledWith(expect.objectContaining({ suggestedName: 'a.pdf' }));
  });
  it('TC-M5-N07 TC-M5-106 a cancelled dialog', async () => {
    picker(rejects('AbortError') as never);
    expect(await saveFile('a.xlsx', blob, 'xlsx')).toBe('Download cancelled.');
  });
  it('TC-M5-N08 TC-M5-107 saving not allowed', async () => {
    picker(rejects('NotAllowedError') as never);
    expect(await saveFile('a.pdf', blob, 'pdf')).toBe('Could not save the file here (NotAllowedError).');
  });
  it('TC-M5-108 without a save dialog the file is downloaded by name and the URL revoked later', async () => {
    vi.useFakeTimers();
    const a = { href: '', download: '', click: vi.fn() };
    vi.stubGlobal('window', {});
    vi.stubGlobal('document', { createElement: () => a });
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:1', revokeObjectURL: vi.fn() });
    expect(await saveFile('a.xlsx', blob, 'xlsx')).toBe('Excel file saved.');
    expect(a).toMatchObject({ href: 'blob:1', download: 'a.xlsx' });
    expect(a.click).toHaveBeenCalled();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1');
  });
  it('TC-M5-107 a build error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    make.makeXlsx.mockRejectedValue(new Error('boom'));
    expect(await exportReport('xlsx', model, ctx)).toBe('Could not save the file here (build).');
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
  it('TC-M5-N09 TC-M5-107 a library that did not load', async () => {
    const fail = Object.assign(new Error('x'), { name: 'LibLoadError' });
    make.makePdf.mockRejectedValue(fail);
    make.makeXlsx.mockRejectedValue(fail);
    expect(await exportReport('pdf', model, ctx)).toBe('PDF library did not load. Check your connection and reload.');
    expect(await exportReport('xlsx', model, ctx)).toBe('Excel library did not load. Check your connection and reload.');
  });
  it('TC-M5-P11 a built file is saved under the report name', async () => {
    picker();
    make.makeXlsx.mockResolvedValue(blob);
    expect(await exportReport('xlsx', { title: 'Monthly report', sub: 'Dec 2026' } as Model, ctx)).toBe('Excel file saved.');
  });
});

describe('the S7 view', () => {
  it('TC-M5-104 a download that ends after the settings changed is discarded', async () => {
    let done!: (r: unknown) => void;
    ensureYears.mockReturnValueOnce(new Promise((r) => (done = r)));
    local.knownYears.mockReturnValue([2024, 2026]);
    const target = document.body.appendChild(document.createElement('div'));
    const view = mount(Reports, { target, props: { meta: { types: [], categories: [], fixed: [], budgets: [] } } });
    const pick = (value: string) => {
      const el = target.querySelector('select')!;
      el.value = value;
      el.dispatchEvent(new Event('change', { bubbles: true }));
      flushSync();
    };
    flushSync();
    pick('loans'); // asks for 2024 and waits
    expect(ensureYears).toHaveBeenCalledWith([2024]);
    pick('weekly');
    done({ ok: true, missing: [2024] });
    await new Promise((r) => setTimeout(r, 0));
    flushSync();
    expect(target.querySelector('.phd h3')!.textContent).toBe('Weekly report');
    expect(target.textContent).not.toContain('Some older entries');
    await unmount(view);
    target.remove();
  });
  it('TC-M5-104 an export that waits for charts takes the model and the charts of the newest settings', async () => {
    local.entriesBetween.mockReturnValue([{ id: 'e1', date: T, catId: 'c', typeId: 't', kind: 'receivable', amount: 5, person: 'Ravi', status: 'open', deleted: false }]);
    const target = document.body.appendChild(document.createElement('div'));
    const view = mount(Reports, { target, props: { meta: { types: [], categories: [], fixed: [], budgets: [] } } });
    flushSync();
    expect(drawn.length).toBeGreaterThan(0); // still drawing
    [...target.querySelectorAll('button')].find((b) => b.textContent === 'PDF')!.click();
    const el = target.querySelector('select')!;
    el.value = 'yearly';
    el.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    await vi.waitFor(() => {
      for (const done of drawn.splice(0)) done({ destroy() {}, update() {}, data: { datasets: [] } });
      expect(make.makePdf).toHaveBeenCalled();
    });
    const [sent, ctx] = make.makePdf.mock.calls[0];
    expect(sent.params.type).toBe('yearly');
    expect(Object.keys(ctx.charts).length).toBeGreaterThan(0);
    await unmount(view);
    target.remove();
  });
});
