// M5 Excel export (M5-LLD §5, ADR-014): model in, Blob out. t() runs on app strings only; user text is written raw.
import type { Worksheet } from 'exceljs';
import { fmtFor, highlights, isGone, liveName, subOf, titleOf, type Model } from '../domain/reports.ts';
import { isLive } from '../domain/budget.ts';
import { loanState } from '../domain/entries.ts';
import { catLabel } from '../domain/settings.ts';
import { t } from '../i18n/translate.ts';
import type { ExportCtx } from './pdf.ts';

type Kind = 'text' | 'money' | 'pct' | 'date' | 'int';
type Col = [header: string, kind: Kind, wrap?: boolean];
type Value = string | number | null;

const BLUE = 'FF1240E0';
const solid = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } });
const right = (k: Kind) => k === 'money' || k === 'pct' || k === 'int';

// UTC, because ExcelJS turns a Date into a serial in UTC: the same calendar day everywhere (REP-05).
export const excelDate = (s: string): Date => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));

export const sheetName = (name: string, lang?: string): string => t(name, {}, lang).replace(/[\\/*?:[\]]/g, ' ').slice(0, 31);

export async function makeXlsx(model: Model, ctx: ExportCtx): Promise<Blob> {
  const { default: ExcelJS } = await import('exceljs').catch((cause) => {
    throw Object.assign(new Error('Excel library did not load', { cause }), { name: 'LibLoadError' });
  });
  const fmt = fmtFor(ctx.lang), T = fmt.t;
  const money = (n: number) => `${n < 0 ? '−' : ''}${ctx.cur}${Math.round(Math.abs(n)).toLocaleString('en-IN')}`;
  const formats: Partial<Record<Kind, string>> = { money: `"${ctx.cur}"#,##0;[Red]-"${ctx.cur}"#,##0`, pct: '0%', date: 'dd mmm yyyy' };
  const shown = (v: Value, k: Kind) => (v === null || v === '' ? '' : k === 'money' ? money(+v) : k === 'date' ? '30 Sep 2026' : k === 'pct' ? '100%' : String(v));

  const wb = new ExcelJS.Workbook();
  wb.creator = 'PaisaFlow';

  // Header row plus body; returns the last row written. Width = longest text + 3, within 10 and 46 (wrap) or 60.
  const table = (ws: Worksheet, at: number, cols: Col[], rows: Value[][], foot?: Value[]) => {
    const all = foot ? [...rows, foot] : rows;
    cols.forEach(([header, kind, wrap], i) => {
      const head = ws.getRow(at).getCell(i + 1);
      head.value = T(header);
      head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      head.fill = solid(BLUE);
      head.alignment = { vertical: 'middle', horizontal: right(kind) ? 'right' : 'left', wrapText: true };
      all.forEach((row, r) => {
        const cell = ws.getRow(at + 1 + r).getCell(i + 1), v = row[i];
        cell.value = kind === 'date' && v ? excelDate(String(v)) : v ?? '';
        if (formats[kind]) cell.numFmt = formats[kind]!;
        cell.alignment = { vertical: 'top', wrapText: !!wrap, horizontal: right(kind) ? 'right' : 'left' };
        if (r === rows.length) { cell.font = { bold: true }; cell.fill = solid('FFEAF0FF'); }
      });
      const longest = Math.max(T(header).length, ...all.map((row) => shown(row[i], kind).length));
      const column = ws.getColumn(i + 1);
      column.width = Math.max(column.width ?? 0, Math.min(wrap ? 46 : 60, Math.max(10, longest + 3)));
    });
    return at + all.length;
  };

  const sheet = (name: string, width: number) => {
    const ws = wb.addWorksheet(sheetName(name, ctx.lang), { views: [{ state: 'frozen', ySplit: 4, showGridLines: false }] });
    ws.mergeCells(1, 1, 1, width);
    ws.mergeCells(2, 1, 2, width);
    const title = ws.getCell(1, 1), sub = ws.getCell(2, 1);
    title.value = titleOf(model, fmt);
    title.font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } };
    title.fill = solid(BLUE);
    sub.value = `${subOf(model, fmt)} · ${T('generated')} ${fmt.date(ctx.today)}`;
    sub.font = { size: 10, color: { argb: 'FF5B6782' } };
    return ws;
  };
  const list = (name: string, cols: Col[], rows: Value[][], foot?: Value[]) => {
    const ws = sheet(name, cols.length);
    table(ws, 4, cols, rows, foot);
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: cols.length } };
    return ws;
  };

  const { loan, type: loansType } = { loan: model.loan, type: model.params.type === 'loans' };
  const figures: [string, number, Kind?][] = loansType
    ? [['To receive', loan.toGet], ['To pay', loan.toPay], ['Net position', loan.toGet - loan.toPay], ['Lent in total', loan.lent], ['Borrowed in total', loan.borrowed]]
    : [['Income', model.income], ['Spent', model.spent], ['Saved', model.saved], ['Savings rate', model.rate / 100, 'pct'], ['Fixed costs', model.fixedSp],
      ['Unwanted spends', model.wants], ['Average spend per day', Math.round(model.avgDay)]];
  const summary = sheet('Summary', 2);
  const end = table(summary, 4, [['Key figure', 'text'], ['Value', 'money']], figures.map(([label, value]) => [T(label), value]));
  figures.forEach(([, , kind], i) => { if (kind === 'pct') summary.getCell(5 + i, 2).numFmt = '0%'; });
  table(summary, end + 3, [['Highlight', 'text'], ['Detail', 'text', true]], highlights(model, money, fmt));
  summary.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: 2 } };

  const cat = (id: string | null | undefined) => catLabel(id ?? '', model.categories);
  // ids follow the rows from row 5; false marks a row that names no category.
  const grey = (ws: Worksheet, col: number, ids: (string | null | undefined | false)[]) => ids.forEach((id, i) => {
    if (id === false || !isGone(model.categories, id)) return;
    const c = ws.getCell(5 + i, col);
    c.font = { ...c.font, color: { argb: 'FF5B6782' } };
  });
  if (!loansType) {
    if (model.multiMonth) {
      const total = (key: 'salary' | 'extra' | 'wants') => model.per.reduce((n, m) => n + m[key], 0);
      const top = model.cats[0];
      const statement = list('Statement', [['Month', 'text'], ['Rank by spend', 'int'], ['Salary', 'money'], ['Extra income', 'money'], ['Fixed costs', 'money'],
        ['Spent', 'money'], ['Unwanted spends', 'money'], ['Saved', 'money'], ['Savings rate', 'pct'], ['Top category', 'text', true], ['Top category amount', 'money']],
        model.per.map((m) => [fmt.ym(m.ym), m.rank ?? '', m.salary, m.extra, m.fixed, m.spent, m.wants, m.saved, m.rate / 100,
          m.top ? cat(m.top[0]) : '', m.top?.[1] ?? 0]),
        [T('Total'), '', total('salary'), total('extra'), model.fixedSp, model.spent, total('wants'), model.saved, model.rate / 100,
          top ? cat(top[0]) : '', top?.[1] ?? 0]);
      grey(statement, 10, [...model.per.map((m) => m.top ? m.top[0] : false), top ? top[0] : false]);
    }
    const GROUPS: Record<string, string> = { need: 'Need', want: 'Want', save: 'Saving' };
    const group = (id: string) => {
      const grp = model.categories.find((c) => c.id === id && isLive(c))?.grp;
      return grp && GROUPS[grp] ? T(GROUPS[grp]) : '';
    };
    const b = model.budget, share = (v: number, of: number) => (of ? v / of : 0);
    const categories = list('Categories', [['Category', 'text'], ['Group', 'text'], ['Spent', 'money'], ['Share of spending', 'pct'], ['Budget', 'money'], ['Budget used', 'pct']],
      model.cats.map(([id, v]) => {
        const lim = b?.limits[id] ?? 0;
        return [cat(id), group(id), v, share(v, model.spent), lim || '', lim ? v / lim : ''];
      }),
      [T('Total'), '', model.spent, share(model.spent, model.spent), b?.spendLimit ?? '', b?.spendLimit ? model.spent / b.spendLimit : '']);
    grey(categories, 1, model.cats.map(([id]) => id));
    const entries = list('Entries', [['Date', 'date'], ['Category', 'text'], ['Type', 'text'], ['Note', 'text', true], ['Person', 'text'], ['Fixed', 'text'], ['Amount', 'money']],
      model.list.map((e) => [e.date, cat(e.catId), liveName(model.types, e.typeId, fmt), e.note ?? '', e.person ?? '', e.fixedId ? T('Yes') : '', e.amount]));
    grey(entries, 2, model.list.map((e) => e.catId));
  }
  const STATUS = { settled: 'Settled', overdue: 'Overdue', pending: 'Pending' };
  list('Loans', [['Date', 'date'], ['Person', 'text'], ['Type', 'text'], ['Note', 'text', true], ['Amount', 'money'], ['Due date', 'date'], ['Status', 'text'], ['Settled on', 'date']],
    model.loans.map((e) => [e.date, e.person ?? '', T(e.kind === 'payable' ? 'Borrowed' : 'Lent'), e.note ?? '', e.amount, e.due ?? '',
      T(STATUS[loanState(e, model.today)!]), (e.status === 'settled' && e.settledOn) || '']));

  return new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
