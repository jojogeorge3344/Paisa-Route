// M5 PDF export (M5-LLD §4, ADR-013). Real jsPDF; text is read back from the uncompressed WinAnsi stream.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { makePdf, chartImage, pdfText, pdfMoney, type ChartLike, type ExportCtx } from './pdf.ts';
import { buildReport, chartSpecs, type Model, type ReportParams } from '../domain/reports.ts';
import { L, M, MM, T, exp, lent, meta, octNovDec, p, salaries, worked } from '../domain/reports.fixture.ts';
import type { Entry } from '../store/local.ts';
import { t } from '../i18n/translate.ts';

let v = 0;
const model = (params: ReportParams, entries: Entry[]): Model => buildReport(params, { meta: meta(), entries, version: ++v, sub: 'pdf' }, T);
const en: ExportCtx = { lang: 'en', cur: '₹', profileName: 'Asha', today: T };
const bytes = async (b: Blob) => new TextDecoder('windows-1252').decode(await b.arrayBuffer());
const pdf = async (m: Model, ctx: ExportCtx = en) => bytes(await makePdf(m, ctx));
const pages = (raw: string) => raw.match(/\/Type \/Page\b/g)!.length;
const multi3 = () => model(MM('2026-10', '2026-12'), [...octNovDec(), ...salaries()]);
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const fakeChart = (log: string[] = []): ChartLike => ({ stop: () => log.push('stop'), update: (mode) => log.push('update:' + mode),
  canvas: { width: 600, height: 300, toDataURL: (type) => (log.push('toDataURL:' + type), PNG) } });

afterEach(() => vi.doUnmock('jspdf'));

describe('PDF export', () => {
  it('TC-M5-022 characters outside Latin-1 print as ?, rupees as Rs.', () => {
    expect(pdfText('₹ → നന്ദി – Müller €')).toBe('? to ????? - Müller €');
    expect(pdfMoney(-120000, '₹')).toBe('-Rs. 1,20,000');
    expect(pdfMoney(5, '$')).toBe('$ 5');
  });
  it('TC-M5-P09 TC-M5-025 a chart is stopped and fully drawn before capture; a missing or destroyed one is skipped', () => {
    const log: string[] = [];
    expect(chartImage(fakeChart(log))).toBe(PNG);
    expect(log).toEqual(['stop', 'update:none', 'toDataURL:image/png']);
    expect(chartImage(undefined)).toBeNull();
    expect(chartImage({ ...fakeChart(), canvas: null })).toBeNull();
  });
  it('TC-M5-P09 TC-M5-025 charts are captured before the library loads, so a redraw cannot drop them', async () => {
    const chart = fakeChart();
    const made = makePdf(multi3(), { ...en, charts: { pTrend: chart } });
    chart.canvas = null; // Chart.js destroy() on a settings change
    expect(await bytes(await made)).toContain('/Subtype /Image');
  });
  it('TC-M5-P08 TC-M5-023 A4 with header, KPI tiles, statement with totals and page numbers on every page', async () => {
    const m = multi3();
    const charts = Object.fromEntries(chartSpecs(m).map(([id]) => [id, fakeChart()]));
    const raw = await pdf(m, { ...en, charts });
    expect(raw).toMatch(/\/MediaBox \[0 0 595\.2\d* 841\.8\d*\]/);
    for (const s of ['PaisaFlow', 'Multi-month comparison', 'Asha', 'generated 13 Dec 2026', 'INCOME', 'AVG / DAY', 'Monthly statement', 'Total',
      'Spending by category', 'Where the money went each month', 'Top 5 one-off expenses', 'PaisaFlow report']) expect(raw, s).toContain(s);
    expect(raw).toContain('/Subtype /Image');
    const n = pages(raw);
    expect(n).toBeGreaterThan(1);
    for (let i = 1; i <= n; i++) expect(raw).toContain(`Page ${i} of ${n}`);
  });
  it('TC-M5-013 the salary change is written with "to"', async () => {
    expect(await pdf(multi3())).toContain('+Rs. 5,000 · Dec 2026 \\(Rs. 50,000 to Rs. 55,000\\)');
  });
  it('TC-M5-P10 TC-M5-024 German labels, months and footer; other languages get English', async () => {
    const de = await pdf(multi3(), { ...en, lang: 'de' });
    for (const s of [t('Monthly statement', {}, 'de'), t('Multi-month comparison', {}, 'de'), 'PaisaFlow-Bericht', 'Seite 1 of', 'Dez']) expect(de, s).toContain(s);
    const ml = await pdf(multi3(), { ...en, lang: 'ml' });
    expect(ml).toContain('Monthly statement');
    expect(ml).toContain('Page 1 of');
  });
  it('TC-M5-N06 TC-M5-109 an empty period still has its header and page number', async () => {
    const raw = await pdf(model(M('2026-12'), []));
    for (const s of ['Monthly report', 'No entries in this period.', 'Page 1 of 1']) expect(raw, s).toContain(s);
  });
  it('TC-M5-N06 TC-M5-016 a period with only a loan is not empty', async () => {
    const raw = await pdf(model(M('2026-12'), [lent(2000)]));
    for (const s of ['Loans: borrowed and lent', 'Ravi', 'Category breakdown']) expect(raw, s).toContain(s);
    expect(raw).not.toContain('No entries in this period.');
    expect(raw).not.toContain('Transactions');
  });
  it('TC-M5-109 loans report: statuses, five tiles, "No loans yet."', async () => {
    const raw = await pdf(model(L, [lent(2000, { due: '2026-12-10' })]));
    for (const s of ['TO RECEIVE', 'BORROWED', 'Ravi', 'Overdue · due 10 Dec 2026']) expect(raw, s).toContain(s);
    expect(raw).not.toContain('INCOME');
    expect(await pdf(model(L, []))).toContain('No loans yet.');
  });
  it('TC-M5-109 a deleted category is Uncategorised, in the PDF language', async () => {
    expect(await pdf(model(M('2026-12'), [exp(100, '2026-12-02', 'c-gone')]))).toContain('Uncategorised');
  });
  it('TC-M5-109 an unknown category is grey in every table, a live one is not', async () => {
    const colours = (raw: string, s: string) => raw.split(`(${s}) Tj`).slice(0, -1)
      .map((_, i, before) => before.slice(0, i + 1).join('').match(/[\d. ]+ (?:rg|g)\n/g)!.at(-1)!.trim());
    const gone = [exp(900, '2026-12-02', 'c-gone'), exp(5, '2026-12-03', 'c-food')];
    for (const m of [model(M('2026-12'), gone), model(MM('2026-11', '2026-12'), gone)]) {
      const raw = await pdf(m), grey = colours(raw, 'Uncategorised');
      expect(grey.length).toBeGreaterThanOrEqual(3); // breakdown or statement and its total, top 5, transactions
      expect(new Set(grey).size).toBe(1);
      expect(grey[0]).toMatch(/^0\.3[56]\d* 0\.40\d* 0\.5[01]\d* rg$/);
      expect(colours(raw, 'Food')).not.toContain(grey[0]);
    }
  });
  it('TC-M5-103 transactions are included only when ticked', async () => {
    expect(await pdf(model(M('2026-12'), worked()))).toContain('Transactions \\(5\\)');
    expect(await pdf(model(p({ tx: false }), worked()))).not.toContain('Transactions');
  });
  it('TC-M5-021 user text in Indic script prints as ? and long names wrap', async () => {
    const raw = await pdf(model(M('2026-12'), [exp(5, '2026-12-02', 'c-food', { note: 'നന്ദി ' + 'x'.repeat(200) })]), { ...en, profileName: 'ആശ' });
    expect(raw).toMatch(/\?{5}/);
    expect(raw).not.toMatch(/[ഀ-ൿ]/);
  });
  it('TC-M5-N09 TC-M5-107 a library that does not load is reported as LibLoadError', async () => {
    vi.resetModules();
    vi.doMock('jspdf', () => { throw new Error('x'); });
    await expect((await import('./pdf.ts')).makePdf(model(M('2026-12'), []), en)).rejects.toHaveProperty('name', 'LibLoadError');
  });
});
