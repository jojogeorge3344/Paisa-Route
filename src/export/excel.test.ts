// M5 Excel export (M5-LLD §5, ADR-014). Real ExcelJS; every workbook is read back.
import { describe, it, expect, vi, afterEach } from 'vitest';
import ExcelJS from 'exceljs';
import { makeXlsx, excelDate, sheetName } from './excel.ts';
import type { ExportCtx } from './pdf.ts';
import { buildReport, type Model, type ReportParams } from '../domain/reports.ts';
import { L, M, MM, T, E, exp, lent, meta, octNovDec, plan, sal, worked } from '../domain/reports.fixture.ts';
import type { Entry } from '../store/local.ts';
import { setLangLocal } from '../i18n/translate.ts';

declare const process: { env: Record<string, string | undefined> }; // no @types/node in this project
const tz = process.env.TZ;
afterEach(() => {
  if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
  setLangLocal('en');
  vi.doUnmock('exceljs');
});

let v = 0;
const model = (params: ReportParams, entries: Entry[]): Model =>
  buildReport(params, { meta: meta({ budgets: [plan] }), entries, version: ++v, sub: 'xlsx' }, T);
const ctx: ExportCtx = { lang: 'en', cur: '₹', profileName: 'Asha', today: T };
const read = async (m: Model, c: ExportCtx = ctx) => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await (await makeXlsx(m, c)).arrayBuffer());
  return wb;
};
const names = (wb: ExcelJS.Workbook) => wb.worksheets.map((w) => w.name);
const sheet = (wb: ExcelJS.Workbook, name: string) => wb.getWorksheet(name)!;
const colNo = (ws: ExcelJS.Worksheet, header: string) => (ws.getRow(4).values as unknown[]).indexOf(header);
const column = (ws: ExcelJS.Worksheet, header: string) => ws.getColumn(colNo(ws, header));
const values = (ws: ExcelJS.Worksheet, header: string) =>
  Array.from({ length: ws.rowCount - 4 }, (_, i) => ws.getRow(5 + i).getCell(colNo(ws, header)).value);
const beside = (ws: ExcelJS.Worksheet, label: string) => {
  for (let i = 1; i <= ws.rowCount; i++) if (ws.getRow(i).getCell(1).value === label) return ws.getRow(i).getCell(2);
  throw new Error('no row ' + label);
};
const monthly = () => model(M('2026-12'), worked());

describe('Excel export', () => {
  it('TC-M5-026 Monthly: four sheets, frozen bold header on row 4', async () => {
    const wb = await read(monthly());
    expect(names(wb)).toEqual(['Summary', 'Categories', 'Entries', 'Loans']);
    for (const w of wb.worksheets) {
      expect(w.views[0]).toMatchObject({ state: 'frozen', ySplit: 4 });
      expect(w.getRow(4).getCell(1).font.bold).toBe(true);
      expect(w.autoFilter).toBeTruthy();
    }
    expect(sheet(wb, 'Entries').getCell('A1').value).toBe('Monthly report');
    expect(sheet(wb, 'Entries').getCell('A2').value).toBe('Dec 2026 · generated 13 Dec 2026');
  });
  it('TC-M5-P11 TC-M5-027 Multi-month adds Statement with a Total row; Loans & dues has two sheets', async () => {
    const wb = await read(model(MM('2026-10', '2026-12'), octNovDec()));
    expect(names(wb)).toEqual(['Summary', 'Statement', 'Categories', 'Entries', 'Loans']);
    const s = sheet(wb, 'Statement');
    expect(s.getRow(s.rowCount).getCell(1).value).toBe('Total');
    expect(values(s, 'Month').slice(0, 3)).toEqual(['Oct 2026', 'Nov 2026', 'Dec 2026']);
    expect(values(s, 'Rank by spend').slice(0, 3)).toEqual([3, 1, 2]);
    expect(names(await read(model(L, [lent(10)])))).toEqual(['Summary', 'Loans']);
  });
  it('TC-M5-028 the same calendar day in every time zone', async () => {
    for (const zone of ['Asia/Kolkata', 'America/Los_Angeles']) {
      process.env.TZ = zone;
      const e = sheet(await read(model(M('2026-12'), [exp(5, '2026-12-05')])), 'Entries');
      const cell = e.getRow(5).getCell(colNo(e, 'Date'));
      expect((cell.value as Date).getTime()).toBe(Date.UTC(2026, 11, 5));
      expect(cell.numFmt).toBe('dd mmm yyyy');
    }
    expect(excelDate('2026-12-05').toISOString()).toBe('2026-12-05T00:00:00.000Z');
  });
  it('TC-M5-029 money and percentage formats', async () => {
    const s = sheet(await read(model(M('2026-12'), [sal(12000), exp(5640)])), 'Summary');
    expect(beside(s, 'Income')).toMatchObject({ value: 12000, numFmt: '"₹"#,##0;[Red]-"₹"#,##0' });
    expect(beside(s, 'Savings rate')).toMatchObject({ value: 0.53, numFmt: '0%' });
    expect(beside(s, 'Top category').value).toBe('Food · ₹5,640 (100%)');
  });
  it('TC-M5-030 column widths stay between 10 and 46 or 60; sheet names are legal', async () => {
    const e = sheet(await read(model(M('2026-12'), [exp(5, '2026-12-01', 'c-rent', { note: 'n'.repeat(200) })])), 'Entries');
    expect(column(e, 'Note').width).toBe(46);
    expect(column(e, 'Note').alignment?.wrapText ?? e.getRow(5).getCell(colNo(e, 'Note')).alignment.wrapText).toBe(true);
    expect(column(e, 'Category').width).toBe(11);
    expect(e.columns.every((c) => c.width! >= 10 && c.width! <= 60)).toBe(true);
    expect(sheetName('Summary: Jan/Feb [x] very long name over limit')).toMatch(/^[^\\/*?:[\]]{1,31}$/);
  });
  it('TC-M5-109 unknown category and type, raw user text, never a formula', async () => {
    setLangLocal('hi');
    const wb = await read(model(M('2026-12'), [exp(1, '2026-12-01', 'c-gone', { note: 'Food', typeId: 't-gone' }),
      exp(2, '2026-12-02', 'c-food', { note: '=1+1' })]), { ...ctx, lang: 'hi' });
    const e = wb.worksheets[2], head = e.getRow(4).values as string[];
    const at = (row: number, n: number) => e.getRow(row).getCell(n).value;
    expect(head[1]).not.toBe('Date'); // app text follows the selected language
    expect(at(5, 4)).toBe('Food'); // a note that is also a dictionary key is left alone
    expect(at(6, 4)).toBe('=1+1');
    expect(at(5, 2)).toBe('Uncategorised');
    expect(at(5, 3)).toBe('Uncategorised');
  });
  it('TC-M5-109 an unknown category is grey wherever it is named, a live one is not', async () => {
    const wb = await read(model(MM('2026-11', '2026-12'), [exp(900, '2026-12-02', 'c-gone'), exp(5, '2026-11-03', 'c-food')]));
    const grey = (name: string, header: string) => {
      const ws = sheet(wb, name), n = colNo(ws, header);
      return Array.from({ length: ws.rowCount - 4 }, (_, i) => ws.getRow(5 + i).getCell(n))
        .map((c) => [c.value, c.font?.color?.argb === 'FF5B6782']);
    };
    // The month with no entries names no category; the total row names the top one.
    expect(grey('Statement', 'Top category')).toEqual([['Food', false], ['Uncategorised', true], ['Uncategorised', true]]);
    expect(grey('Categories', 'Category')).toEqual([['Uncategorised', true], ['Food', false], ['Total', false]]);
    expect(grey('Entries', 'Category').filter(([, g]) => g).map(([v]) => v)).toEqual(['Uncategorised']);
    expect(sheet(wb, 'Statement').getRow(7).getCell(colNo(sheet(wb, 'Statement'), 'Top category')).font.bold).toBe(true);
  });
  it('TC-M5-P05 categories carry group, share and budget with a Total row; an empty report still exports', async () => {
    const c = sheet(await read(monthly()), 'Categories');
    const food = values(c, 'Category').indexOf('Food');
    expect(values(c, 'Group')[food]).toBe('Need');
    expect(values(c, 'Budget')[food]).toBe(10000);
    expect(c.getRow(c.rowCount).getCell(1).value).toBe('Total');
    const empty = sheet(await read(model(M('2026-11'), [])), 'Categories');
    expect(empty.getRow(empty.rowCount).getCell(colNo(empty, 'Spent')).value).toBe(0);
  });
  it('TC-M5-016 loans list status and a separate settled date', async () => {
    const l = sheet(await read(model(L, [lent(10, { status: 'settled', settledOn: '2026-11-10' }), E('2026-12-05', 'payable', 5, 'c-borrowed',
      { person: 'Anu', status: 'open', due: '2026-12-10' })])), 'Loans');
    expect(values(l, 'Status')).toEqual(['Settled', 'Overdue']);
    expect(values(l, 'Type')).toEqual(['Lent', 'Borrowed']);
    expect((values(l, 'Settled on')[0] as Date).getTime()).toBe(Date.UTC(2026, 10, 10));
    expect((values(l, 'Due date')[1] as Date).getTime()).toBe(Date.UTC(2026, 11, 10));
  });
  it('TC-M5-N09 TC-M5-107 a library that does not load is reported as LibLoadError', async () => {
    vi.resetModules();
    vi.doMock('exceljs', () => { throw new Error('x'); });
    await expect((await import('./excel.ts')).makeXlsx(monthly(), ctx)).rejects.toHaveProperty('name', 'LibLoadError');
  });
});
