// @vitest-environment jsdom
// M2 S4 view (M2-LLD §4, Test-Spec TC-M2-1xx). Fake local store and sync; today = 2026-12-13.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import type { Entry, Meta } from '../store/local.ts';
import { seedMeta } from '../domain/settings.ts';
import Dashboard, { charts } from './Dashboard.svelte';
import { setLangLocal } from '../i18n/translate.ts';
import { onToast } from '../ui/ui.ts';

const h = vi.hoisted(() => ({
  entries: [] as unknown[], known: [2026], sub: 0, version: 0, render: new Set<() => void>(), records: new Map<string, unknown>(),
  fileIds: {} as Record<string, string>, lastSync: {} as Record<string, number>, status: new Set<(s: { state: string }) => void>(),
}));
const local = vi.hoisted(() => ({
  entriesBetween: vi.fn(() => [...h.entries]), knownYears: vi.fn(() => [...h.known]), getMeta: vi.fn(() => ({})), // non-null: the store is open
  getDevice: vi.fn(() => ({ sub: 's' + h.sub, fileIds: h.fileIds, lastSync: h.lastSync })), getEntry: vi.fn((id: string) => h.records.get(id)),
  dataVersion: vi.fn(() => h.version),
  putEntry: vi.fn(), putRecord: vi.fn(), putPrefs: vi.fn(), setBoot: vi.fn(),
}));
const ensureYears = vi.hoisted(() => vi.fn());
const chartLog = vi.hoisted(() => ({ made: [] as { cfg: any }[], destroyed: 0, live: new Map<unknown, unknown>(),
  build: null as null | (() => Promise<unknown>) })); // build: overrides the shared builder (slow or failing library)
vi.mock('chart.js/auto', () => ({ default: class {
  static defaults = { color: '', borderColor: '', font: { family: '' } };
  static getChart = (c: unknown) => chartLog.live.get(c);
  canvas: unknown; cfg: unknown;
  constructor(canvas: unknown, cfg: unknown) { this.canvas = canvas; this.cfg = cfg; chartLog.live.set(canvas, this); chartLog.made.push(this as never); }
  destroy() { chartLog.destroyed++; chartLog.live.delete(this.canvas); }
} }));
vi.mock('../ui/chart.ts', async (orig) => {
  const real = await orig<typeof import('../ui/chart.ts')>();
  return { ...real, chart: (c: HTMLCanvasElement, cfg: never) => (chartLog.build ? chartLog.build() : real.chart(c, cfg)) };
});
vi.mock('../store/local.ts', () => local);
vi.mock('../store/sync.ts', () => ({ ensureYears,
  on: (_: string, fn: (s: { state: string }) => void) => { h.status.add(fn); return () => h.status.delete(fn); } }));
vi.mock('../main.ts', () => ({ onRender: (fn: () => void) => { h.render.add(fn); return () => h.render.delete(fn); }, go: vi.fn() }));
// money() reads getMeta() itself; faked so TC-M2-101 counts only the view's reads.
vi.mock('../i18n/translate.ts', async (orig) => ({ ...(await orig<typeof import('../i18n/translate.ts')>()),
  money: (n: number) => (n < 0 ? '−' : '') + '₹' + Math.abs(n).toLocaleString('en-IN') }));

let seq = 0;
const E = (date: string, kind: string, amount: number, catId = 'c-food', extra: Partial<Entry> = {}): Entry => ({
  id: 'e-' + ++seq, date, kind, amount, catId, typeId: seedMeta().categories.find((c) => c.id === catId)?.typeId, updatedAt: 1, deviceId: 'd',
  deleted: false, ...extra,
});
const loan = (kind: 'receivable' | 'payable', amount: number, person: string, due: string | null) =>
  E('2026-12-01', kind, amount, kind === 'payable' ? 'c-borrowed' : 'c-hand-loan-given', { person, due, status: 'open' });
const fx = (name: string, day: number) => ({ id: 'f-' + name, name, catId: 'c-rent', amount: 15000, day, from: '2026-01', until: null, active: true,
  updatedAt: 1, deviceId: 'd', deleted: false });
const meta = (patch: Partial<Meta> = {}): Meta => ({ ...seedMeta(), fixed: [], budgets: [], prefs: { lang: 'en', theme: 'light', currency: '₹' }, ...patch });

let target: HTMLElement;
let view: ReturnType<typeof mount> | undefined;
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); flushSync(); };
async function open(m: Meta = meta()) {
  view = mount(Dashboard, { target, props: { meta: m } });
  flushSync();
  await settle();
}
const close = async () => { if (view) await unmount(view); view = undefined; };
const $ = <T extends Element = HTMLElement>(sel: string) => target.querySelector(sel) as unknown as T;
const text = (sel = '') => ((sel ? $(sel) : target)?.textContent ?? '').replace(/\s+/g, ' ').trim();
const kpi = (name: string) => text(`[data-kpi="${name}"] .v`);
const button = (name: string) => [...target.querySelectorAll('button')].find((b) => b.textContent!.trim() === name)!;
function change(label: string, value: string) {
  const el = [...target.querySelectorAll('label.f')].find((l) => l.querySelector('.lbl')!.textContent === label)!
    .querySelector('input,select') as HTMLInputElement;
  el.value = value;
  el.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}
const tap = (name: string) => { button(name).click(); flushSync(); };
const rerender = () => { for (const fn of h.render) fn(); flushSync(); };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 13, 10));
  h.entries = []; h.known = [2026]; h.sub++; h.render.clear(); h.records.clear();
  h.fileIds = {}; h.lastSync = {}; h.status.clear();
  vi.clearAllMocks();
  ensureYears.mockReset().mockResolvedValue({ ok: true, missing: [], reason: null });
  chartLog.made.length = 0; chartLog.destroyed = 0; chartLog.live.clear(); chartLog.build = null;
  location.hash = '#dashboard';
  document.body.innerHTML = '';
  target = document.body.appendChild(document.createElement('div'));
});
afterEach(async () => { await close(); vi.useRealTimers(); });

const data = () => [E('2026-12-01', 'income', 50000, 'c-salary'), E('2026-12-05', 'expense', 7000), E('2026-12-06', 'expense', 2000, 'c-petrol'),
  E('2026-11-01', 'income', 40000, 'c-salary'), E('2026-11-05', 'expense', 1000)];

describe('Dashboard view', () => {
  it('TC-M2-101 TC-M2-P02 a month change recomputes from memory', async () => {
    h.entries = data();
    await open();
    expect([kpi('Income'), kpi('Spent'), kpi('Saved')]).toEqual(['₹50,000', '₹9,000', '₹41,000']);
    expect(text('[data-kpi="Saved"]')).toContain('Savings rate 82%');
    const reads = local.entriesBetween.mock.calls.length;
    change('Month', '2026-11');
    expect([kpi('Income'), kpi('Spent')]).toEqual(['₹40,000', '₹1,000']);
    expect(local.entriesBetween).toHaveBeenCalledTimes(reads);
    expect(local.getMeta).not.toHaveBeenCalled();
  });
  it('TC-M2-P02 a text-box month input (Firefox, desktop Safari) takes only YYYY-MM or empty', async () => {
    h.entries = data();
    await open();
    const input = $<HTMLInputElement>('input[type="month"]');
    input.type = 'text';
    for (const bad of ['Dec 2026', '12/2026', '2026-13', '2026-00']) {
      change('Month', bad);
      expect([input.value, kpi('Income')]).toEqual(['2026-12', '₹50,000']);
    }
    change('Month', '2026-11');
    expect(kpi('Income')).toBe('₹40,000');
    change('Month', '');
    expect(kpi('Income')).toBe('₹50,000');
  });

  it('Period on tile labels in Month, Year and Date range view', async () => {
    await open();
    const labels = () => ['Income', 'Spent'].map((n) => text(`[data-kpi="${n}"] .n`));
    expect(labels()).toEqual(['December 2026', 'December 2026']);
    tap('Year');
    expect(labels()).toEqual(['2026', '2026']);
    tap('Date range');
    change('From', '2026-12-20');
    change('To', '2026-12-05');
    expect(labels()).toEqual(['5 Dec – 20 Dec', '5 Dec – 20 Dec']);
    change('To', '0002-12-05'); // half-typed year: ignored
    expect(labels()[0]).toBe('5 Dec – 20 Dec');
  });
  it('TC-M2-P03 category chips and type filter', async () => {
    h.entries = data();
    await open();
    expect(button('All categories').getAttribute('aria-pressed')).toBe('true');
    tap('Petrol');
    expect([kpi('Income'), kpi('Spent')]).toEqual(['₹0', '₹2,000']);
    expect([button('Petrol').getAttribute('aria-pressed'), button('All categories').getAttribute('aria-pressed')]).toEqual(['true', 'false']);
    tap('All categories');
    change('Type', 't-inc');
    expect([kpi('Income'), kpi('Spent')]).toEqual(['₹50,000', '₹0']);
  });
  it('filters survive a remount (theme or language change)', async () => {
    await open();
    tap('Year');
    await close();
    await open();
    expect(button('Year').getAttribute('aria-pressed')).toBe('true');
  });
  it('TC-M2-104 data changes are shown after a render tick', async () => {
    await open();
    h.entries = data();
    rerender();
    expect(kpi('Income')).toBe('₹50,000');
  });
  it('TC-M2-105 TC-M2-N08 read-only', async () => {
    h.entries = [...data(), loan('receivable', 100, 'A', null)];
    await open();
    expect(text()).not.toContain('Load sample data');
    expect([...target.querySelectorAll('button')].filter((b) => /add|edit|delete|settle/i.test(b.textContent + (b.ariaLabel ?? '')))).toEqual([]);
    expect([local.putEntry, local.putRecord].map((f) => f.mock.calls.length)).toEqual([0, 0]);
  });
  it('TC-M2-P07 TC-M2-014 loan tiles and lists', async () => {
    h.entries = [loan('receivable', 5000, 'Arun', '2026-12-15'), loan('receivable', 3000, 'Neha', '2026-12-10'), loan('receivable', 2000, 'Ravi', null)];
    await open();
    expect(kpi('To receive')).toBe('₹10,000');
    expect(text('[data-kpi="To receive"] .n')).toBe('3 open · overdue 10 Dec');
    expect($('[data-kpi="To receive"] .n').classList.contains('rd')).toBe(true);
    const rows = [...target.querySelectorAll('[data-loans="receivable"] .li > span')].map((x) => x.textContent!.replace(/\s+/g, ' ').trim());
    expect(rows).toEqual(['Neha · overdue 10 Dec', 'Arun · due 15 Dec', 'Ravi']);
    expect([kpi('To pay'), text('[data-kpi="To pay"] .n')]).toEqual(['₹0', '0 open']);
    expect(text('[data-loans="payable"]')).toContain('Nothing to pay');
  });
  it('TC-M2-015 TC-M2-019 TC-M2-P09 category legend and budget rows', async () => {
    h.entries = [E('2026-12-01', 'income', 50000, 'c-salary'), E('2026-12-05', 'expense', 7000)];
    await open();
    expect(text('[data-legend]')).toBe('Food ₹7,000 · 100%');
    const food = '[data-usage="c-food"]';
    expect(text(food)).toContain('₹7,000 / ₹9,000 · 78%');
    expect(text('[data-budget]')).toContain('Salary ₹50,000 · fixed ₹0 · flexible ₹50,000');
    expect(text('[data-trend]')).toContain('Day by day');
  });
  it('TC-M2-021 TC-M2-N06 TC-M2-029 TC-M2-N07 Year view text and empty widgets', async () => {
    await open();
    expect(text()).toContain('No insights yet');
    expect(text()).toContain('No spending');
    tap('Year');
    expect(text('[data-budget]')).toContain('Switch to Month view to compare spending with budget limits.');
    expect(text('[data-trend]')).toContain('Month by month, 2026');
  });
  it('TC-M2-024 TC-M2-P10 TC-M2-110 fixed, coming up and Manage', async () => {
    vi.setSystemTime(new Date(2027, 1, 10, 10));
    await open(meta({ fixed: [fx('Rent A', 31)] }));
    expect(text('[data-coming]')).toContain('Rent A auto-adds on 28 Feb');
    tap('Manage');
    expect(location.hash).toBe('#settings/fixed');
  });
  it('TC-M2-024 the section is hidden when nothing is left, a deleted auto-post included', async () => {
    h.records.set('e-fix-f-Rent-2026-12', { deleted: true });
    await open(meta({ fixed: [fx('Rent', 20)] }));
    expect($('[data-coming]')).toBeNull();
  });
  it('TC-M2-P11 insight cards and markup in names stays text (ADR-020)', async () => {
    h.entries = [loan('receivable', 500, '<b>Ravi</b>', '2026-12-20'), E('2026-12-05', 'expense', 900)];
    await open();
    expect(text()).toContain('<b>Ravi</b> owes you ₹500');
    expect(text()).toContain('Top category: Food');
    expect([...target.querySelectorAll('b')].some((b) => b.textContent === 'Ravi')).toBe(false);
  });
});

describe('Dashboard charts', () => {
  it('TC-M2-109 TC-M2-P13 redrawn once per theme or language change and destroyed on leaving', async () => {
    h.entries = data();
    await open();
    expect(chartLog.made).toHaveLength(2);
    expect([...target.querySelectorAll('canvas')].map((c) => [c.getAttribute('role'), c.getAttribute('aria-label')]))
      .toEqual([['img', 'Income and spending over time'], ['img', 'Spending by category']]);
    document.documentElement.style.setProperty('--mute', '#111111');
    rerender();
    await settle();
    expect([chartLog.made.length, chartLog.destroyed]).toEqual([4, 2]);
    const { default: C } = await import('chart.js/auto');
    expect(C.defaults.color).toBe('#111111');
    setLangLocal('de');
    rerender();
    await settle();
    expect([chartLog.made.length, chartLog.destroyed]).toEqual([6, 4]);
    expect((charts.cTrend as unknown as { cfg: any }).cfg.data.datasets.map((d: any) => d.label)).toEqual(['Einnahmen', 'Ausgegeben', expect.any(String)]);
    setLangLocal('en');
    await close();
    expect([charts.cCat, charts.cTrend, chartLog.live.size]).toEqual([undefined, undefined, 0]);
  });
  it('a chart library that cannot load leaves tiles and lists working', async () => {
    chartLog.build = () => Promise.reject(new Error('import failed'));
    h.entries = data();
    await open();
    expect(kpi('Income')).toBe('₹50,000');
    expect(text('[data-legend]')).toContain('Food ₹7,000');
  });
  it('a draw that resolves after leaving is destroyed', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const destroy = vi.fn();
    chartLog.build = () => gate.then(() => ({ destroy }));
    await open();
    await close();
    release();
    await settle();
    expect(destroy).toHaveBeenCalledTimes(2);
    expect([charts.cCat, charts.cTrend]).toEqual([undefined, undefined]);
  });
});

describe('Dashboard years and empty state', () => {
  const EMPTY = 'Your account has no data yet';
  const year = (y: number) => { tap('Year'); change('Year', String(y)); };
  const asked = (y: number) => ensureYears.mock.calls.filter(([ys]) => (ys as number[]).includes(y)).length;
  const deferred = () => {
    let done!: (missing?: number[]) => void;
    ensureYears.mockImplementation(() => new Promise((r) => (done = (missing = []) => r({ ok: !missing.length, missing, reason: null }))));
    return (missing?: number[]) => done(missing);
  };
  const stores = () => {
    const toasts: string[] = [];
    const off = onToast((x) => toasts.push(x));
    local.putEntry.mockImplementation(async (e: Entry) => { h.entries.push(e); });
    local.putRecord.mockImplementation(async () => {});
    return { toasts, off };
  };
  const load = async () => { tap('Load sample data'); await settle(); };
  const writtenYears = () => new Set(local.putEntry.mock.calls.map(([e]) => (e as Entry).date.slice(0, 4)));

  it('TC-M2-106 TC-M2-P05 an older year shows a note until it arrives, asked once per session', async () => {
    const done = deferred();
    h.known = [2024, 2026];
    await open();
    expect(ensureYears).toHaveBeenCalledWith([2024]);
    year(2024);
    expect(text('[aria-live]')).toContain('Loading 2024…');
    expect(asked(2024)).toBe(1);
    h.entries = [E('2024-03-01', 'income', 123, 'c-salary')];
    h.version++; // the merge
    done();
    await settle();
    expect(text('[aria-live]')).toBe('');
    expect(kpi('Income')).toBe('₹123');
    await close();
    await open();
    expect(ensureYears).toHaveBeenCalledTimes(1);
  });
  it('TC-M2-107 TC-M2-N02 a year that cannot load is noted and the rest still renders', async () => {
    ensureYears.mockResolvedValue({ ok: false, missing: [2024], reason: 'offline' });
    h.known = [2024, 2026];
    h.entries = data();
    await open();
    expect(text('[aria-live]')).toBe("Couldn't load 2024 — showing data on this device");
    expect(kpi('Income')).toBe('₹50,000');
  });
  it('TC-M2-108 an open loan only in an older year counts after the background load', async () => {
    const done = deferred();
    h.known = [2025, 2026];
    await open();
    expect(ensureYears).toHaveBeenCalledWith([2025]);
    expect(text('[aria-live]')).toContain('Loading 2025…');
    h.entries = [{ ...loan('receivable', 700, 'Old', null), date: '2025-04-01' }];
    h.version++;
    done();
    await settle();
    expect(kpi('To receive')).toBe('₹700');
  });
  it('a failed background year is asked again on a filter change, not on a data change', async () => {
    ensureYears.mockResolvedValueOnce({ ok: false, missing: [2025], reason: 'offline' });
    h.known = [2025, 2026];
    await open();
    rerender();
    await settle();
    expect(ensureYears).toHaveBeenCalledTimes(1);
    tap('Date range');
    await settle();
    expect(ensureYears).toHaveBeenCalledTimes(2);
    change('From', '2025-12-20');
    change('To', '2026-01-10');
    await settle();
    expect(ensureYears.mock.calls[1]).toEqual([[2025]]);
    expect(text('[aria-live]')).toBe('');
  });
  it('TC-M2-029 no empty state while a year is only in Drive', async () => {
    deferred();
    h.known = [2024, 2026];
    await open();
    expect(text()).not.toContain(EMPTY);
  });
  it('TC-M2-029 no empty state until this device has synced a current year that is in Drive (OP-M2-13)', async () => {
    const file = 'paisaflow-entries-2026.json';
    h.fileIds = { [file]: 'f1' };
    await open();
    expect(text()).not.toContain(EMPTY);
    expect(button('Load sample data')).toBeUndefined();
    h.lastSync = { [file]: 1 }; // the pull succeeded and brought nothing: no change event, only the status
    for (const fn of h.status) fn({ state: 'saved' });
    flushSync();
    expect(text()).toContain(EMPTY);
  });
  it('TC-M2-102 TC-M2-P12 Load sample data writes records and clears the empty card', async () => {
    const { toasts, off } = stores();
    await open();
    expect(text()).toContain(EMPTY);
    await load();
    expect(local.putRecord).toHaveBeenCalledWith('fixed', expect.objectContaining({ name: 'House rent' }));
    expect(writtenYears()).toContain('2026');
    expect(toasts).toEqual(['Sample data loaded']);
    expect(text()).not.toContain(EMPTY);
    off();
  });
  it('TC-M2-103 early in the year the sample reaches into the previous year', async () => {
    const { off } = stores();
    vi.setSystemTime(new Date(2026, 2, 10, 10));
    await open();
    await load();
    expect(writtenYears()).toContain('2025');
    off();
  });
  it('TC-M2-104 data that arrived meanwhile is shown and nothing is written', async () => {
    const { toasts, off } = stores();
    await open();
    h.entries = data();
    await load();
    expect([local.putEntry.mock.calls.length, local.putRecord.mock.calls.length, toasts.length]).toEqual([0, 0, 0]);
    expect(kpi('Income')).toBe('₹50,000');
    off();
  });
  it('TC-M2-102 a failing write toasts, re-enables the button and keeps what was saved', async () => {
    const { toasts, off } = stores();
    local.putRecord.mockRejectedValueOnce(new Error('full'));
    await open();
    await load();
    expect(toasts).toEqual(["Couldn't save. Try again."]);
    expect(button('Load sample data').disabled).toBe(false);
    local.putEntry.mockImplementationOnce(async (e: Entry) => { h.entries.push(e); }).mockRejectedValueOnce(new Error('full'));
    await load();
    expect(toasts).toHaveLength(2);
    expect(text()).not.toContain(EMPTY);
    off();
  });
});
