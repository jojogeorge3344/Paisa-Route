// M5 PDF export (M5-LLD §4, ADR-013): model in, Blob out; it never reads the store, saves or shows messages.
import { chartSpecs, fmtFor, highlights, isEmpty, isGone, liveName, loanStatus, subOf, titleOf, type ChartId, type Model } from '../domain/reports.ts';
import { loanState } from '../domain/entries.ts';

export type ChartLike = { stop(): unknown; update(mode: 'none'): unknown;
  canvas: { width: number; height: number; toDataURL(type: 'image/png'): string } | null };
export interface ExportCtx { lang: string; cur: string; profileName: string; today: string; charts?: Partial<Record<ChartId, ChartLike>> }

type RGB = [number, number, number];
type Cell = string | { content: string; styles: { textColor: RGB } };
const INK: RGB = [11, 18, 38], BLUE: RGB = [18, 64, 224], MUTE: RGB = [91, 103, 130], LINE: RGB = [232, 236, 244];
const GREEN: RGB = [10, 122, 80], GONE: RGB = [154, 164, 184], RED: RGB = [180, 24, 63], AMBER: RGB = [138, 75, 0], WHITE: RGB = [255, 255, 255];

// Helvetica is WinAnsi: no Indic scripts and no ₹ (OP-M5-4).
export const pdfText = (s: string): string =>
  [...s.replace(/→/g, 'to').replace(/[−–—]/g, '-')].map((c) => (c !== '€' && c.codePointAt(0)! > 0xff ? '?' : c)).join('');

export const pdfMoney = (n: number, cur: string): string =>
  `${n < 0 ? '-' : ''}${cur === '₹' ? 'Rs.' : cur} ${Math.round(Math.abs(n)).toLocaleString('en-IN')}`;

// Ends a running animation and draws the last frame first; a destroyed chart has no canvas.
export function chartImage(c: ChartLike | undefined): string | null {
  if (!c?.canvas) return null;
  c.stop();
  c.update('none');
  return c.canvas.toDataURL('image/png');
}

export async function makePdf(model: Model, ctx: ExportCtx): Promise<Blob> {
  // Captured before any await: a redraw while the library loads destroys the charts.
  const shots = chartSpecs(model).map(([id, title, wide]) => {
    const chart = ctx.charts?.[id], img = chartImage(chart);
    return { title, wide, img, w: chart?.canvas?.width, h: chart?.canvas?.height };
  });
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable/es')]).catch((cause) => {
    throw Object.assign(new Error('PDF library did not load', { cause }), { name: 'LibLoadError' });
  });
  const fmt = fmtFor(ctx.lang === 'de' ? 'de' : 'en');
  const T = (s: string) => pdfText(fmt.t(s)), date = (d: string) => pdfText(fmt.date(d)), rs = (n: number) => pdfMoney(n, ctx.cur);
  const cat = (id: string | null | undefined): Cell => {
    const name = pdfText(liveName(model.categories, id, fmt));
    return isGone(model.categories, id) ? { content: name, styles: { textColor: GONE } } : name; // lighter than MUTE: body text is already dark grey
  };
  const loansType = model.params.type === 'loans';

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), fw = W - 80, hw = (fw - 14) / 2;
  const text = (s: string, x: number, y: number, size: number, bold: boolean, color: RGB = INK, align: 'left' | 'right' = 'left') => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    doc.text(s, x, y, { align });
  };

  doc.setFillColor(...BLUE);
  doc.rect(0, 0, W, 92, 'F');
  text(pdfText(titleOf(model, fmt)), 40, 46, 20, true, WHITE);
  text(`${pdfText(subOf(model, fmt))} · ${pdfText(ctx.profileName)} · ${T('generated')} ${date(ctx.today)}`, 40, 68, 9.5, false, [220, 229, 255]);
  text('PaisaFlow', W - 40, 46, 12, true, WHITE, 'right');

  const { loan } = model;
  const tiles: [string, string, RGB?][] = loansType
    ? [['TO RECEIVE', rs(loan.toGet)], ['TO PAY', rs(loan.toPay)], ['NET', rs(loan.toGet - loan.toPay)], ['LENT', rs(loan.lent)], ['BORROWED', rs(loan.borrowed)]]
    : [['INCOME', rs(model.income), GREEN], ['SPENT', rs(model.spent), BLUE], ['SAVED', rs(model.saved), model.saved >= 0 ? GREEN : RED],
      ['SAVINGS', model.rate + '%'], ['FIXED', rs(model.fixedSp)], ['AVG / DAY', rs(model.avgDay)]];
  const bw = (fw - (tiles.length - 1) * 8) / tiles.length;
  tiles.forEach(([label, value, color], i) => {
    const x = 40 + i * (bw + 8);
    doc.setDrawColor(...LINE);
    doc.roundedRect(x, 112, bw, 46, 7, 7, 'S');
    text(T(label), x + 8, 128, 7, false, MUTE);
    text(value, x + 8, 146, tiles.length > 5 ? 10 : 11.5, true, color);
  });
  let y = 180;

  // Charts: wide ones take the full width, the others sit two to a row.
  let col = 0;
  for (const { title, wide, img, w, h } of shots) {
    if (!img || !w || !h) continue;
    const cw = wide ? fw : hw, ch = wide ? 175 : 150;
    if (wide && col) { col = 0; y += ch + 15; }
    if (!col && y + ch + 26 > H - 40) { doc.addPage(); y = 50; }
    const x = col ? 40 + hw + 14 : 40;
    doc.setDrawColor(...LINE);
    doc.roundedRect(x, y, cw, ch + 26, 8, 8, 'S');
    text(T(title), x + 10, y + 16, 9.5, true);
    const k = Math.min((cw - 20) / w, (ch - 6) / h);
    doc.addImage(img, 'PNG', x + 10, y + 22, w * k, h * k, undefined, 'FAST'); // FAST: deflate, else a report is megabytes
    if (wide || col) { col = 0; y += ch + 40; } else col = 1;
  }
  if (col) y += 190;
  if (y > 180) y += 8; // keep the first table heading off the chart cards

  const R = { halign: 'right' as const };
  const room = () => { if (y > H - 120) { doc.addPage(); y = 50; } };
  const note = (s: string) => { room(); text(s, 40, y, 10, false, MUTE); y += 28; };
  const table = (title: string, head: string[], body: Cell[][], opts: Record<string, unknown> = {}) => {
    room();
    text(title, 40, y, 11.5, true);
    autoTable(doc, { startY: y + 8, head: [head.map(T)], body, showFoot: 'lastPage', margin: { left: 40, right: 40, bottom: 40 },
      headStyles: { fillColor: BLUE, textColor: 255, fontStyle: 'bold' }, footStyles: { fillColor: [234, 240, 255], textColor: INK, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [245, 247, 252] }, styles: { fontSize: 9, cellPadding: 5, overflow: 'linebreak', valign: 'middle' }, ...opts });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 28;
  };

  if (!loansType && isEmpty(model)) note(T('No entries in this period.'));
  const hl = highlights(model, rs, fmt).map(([a, b]) => [pdfText(a), pdfText(b)]);
  table(T('Highlights'), ['Item', 'Detail'], hl, { columnStyles: { 0: { fontStyle: 'bold', cellWidth: 160 } } });

  if (!loansType && !isEmpty(model)) {
    if (model.multiMonth) {
      const total = (key: 'salary' | 'extra') => rs(model.per.reduce((n, m) => n + m[key], 0));
      table(T('Monthly statement'), ['Month', 'Rank', 'Salary', 'Extra', 'Fixed', 'Spent', 'Saved', 'Top spend'],
        model.per.map((m) => [pdfText(fmt.ym(m.ym)), m.rank ? '#' + m.rank : '-', rs(m.salary), m.extra ? rs(m.extra) : '-', rs(m.fixed),
          rs(m.spent), `${rs(m.saved)} (${m.rate}%)`, m.top ? cat(m.top[0]) : '-']),
        { foot: [[T('Total'), '', total('salary'), total('extra'), rs(model.fixedSp), rs(model.spent), rs(model.saved), model.cats[0] ? cat(model.cats[0][0]) : '']],
          columnStyles: { 1: R, 2: R, 3: R, 4: R, 5: R, 6: R } });
    } else {
      const b = model.budget, pct = (v: number, of: number) => (of ? Math.round((v / of) * 100) : 0) + '%';
      table(T('Category breakdown'), ['Category', 'Spent', 'Share', ...(b ? ['Budget', 'Used'] : [])],
        model.cats.map(([id, v]) => {
          const lim = b?.limits[id] ?? 0;
          return [cat(id), rs(v), pct(v, model.spent), ...(b ? [lim ? rs(lim) : '-', lim ? pct(v, lim) : '-'] : [])];
        }),
        { foot: [[T('Total'), rs(model.spent), pct(model.spent, model.spent), ...(b ? [rs(b.spendLimit), pct(model.spent, b.spendLimit)] : [])]],
          columnStyles: { 1: R, 2: R, 3: R, 4: R } });
    }
    if (model.top5.length) table(T('Top 5 one-off expenses'), ['Date', 'Category', 'Note', 'Amount'],
      model.top5.map((e) => [date(e.date), cat(e.catId), pdfText(e.note ?? ''), rs(e.amount)]), { columnStyles: { 3: R } });
  }

  if (model.loans.length) {
    const tone = { settled: GREEN, overdue: RED, pending: AMBER };
    table(T('Loans: borrowed and lent'), ['Date', 'Person', 'Type', 'Amount', 'Status'],
      model.loans.map((e) => [date(e.date), pdfText(e.person || '-'), T(e.kind === 'payable' ? 'Borrowed' : 'Lent'), rs(e.amount),
        pdfText(loanStatus(e, model.today, fmt))]),
      { columnStyles: { 3: R }, didParseCell: (c: { section: string; column: { index: number }; row: { index: number }; cell: { styles: { textColor: unknown } } }) => {
        if (c.section === 'body' && c.column.index === 4) c.cell.styles.textColor = tone[loanState(model.loans[c.row.index], model.today)!];
      } });
  } else if (loansType) note(T('No loans yet.'));

  if (model.params.tx && !loansType && model.list.length) {
    table(`${T('Transactions')} (${model.list.length})`, ['Date', 'Category', 'Note', 'Type', 'Amount'],
      model.list.map((e) => [date(e.date), cat(e.catId), pdfText(e.note ?? ''), pdfText(liveName(model.types, e.typeId, fmt)), rs(e.amount)]),
      { columnStyles: { 4: R } });
  }

  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    text(T('PaisaFlow report'), 40, H - 22, 8, false, MUTE);
    text(`${T('Page')} ${i} ${T('of')} ${n}`, W - 40, H - 22, 8, false, MUTE, 'right');
  }
  return doc.output('blob');
}
