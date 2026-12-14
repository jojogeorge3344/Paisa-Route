<!-- M5 S7 Reports (M5-LLD §6). Read-only: figures come from domain/reports.ts, files from export/*. -->
<script module lang="ts">
  import { entriesFile } from '../config.ts';
  import { fileName, periodFor, yearsFor, type Model, type ReportData, type ReportParams } from '../domain/reports.ts';
  import { pad } from '../domain/fixed.ts';
  import { makePdf, type ExportCtx } from '../export/pdf.ts';
  import { makeXlsx } from '../export/excel.ts';
  import { t } from '../i18n/translate.ts';
  import { dataVersion, entriesBetween, getDevice, getMeta, knownYears } from '../store/local.ts';
  import { ensureYears } from '../store/sync.ts';

  // LLD §6 defaults.
  export function defaultParams(today: string): ReportParams {
    const ym = today.slice(0, 7), y = +today.slice(0, 4), m = +today.slice(5, 7) - 2;
    const fromYm = m > 0 ? `${y}-${pad(m)}` : `${y - 1}-${pad(m + 12)}`;
    return { type: 'monthly', ym, wk: today, from: fromYm + '-01', to: today, fromYm, toYm: ym, year: y, catId: 'all', tx: true };
  }

  // The last settings per account, kept for this visit only.
  const settings = new Map<string, ReportParams>();

  // Years that could not be downloaded, per account: asked again only when the settings change.
  const failed = new Map<string, Set<number>>();
  type Loaded = { data: ReportData; missing: number[] };

  // Local data at once (NFR-01); `later` re-reads after sync.ensureYears has fetched older years (DP §6.4).
  export function loadReportData(params: ReportParams, today: string, retry: boolean): Loaded & { later: Promise<Loaded> } {
    const period = periodFor(params, today), { sub, fileIds, lastSync } = getDevice(), now = +today.slice(0, 4);
    const read = (): ReportData => ({ meta: getMeta()!, entries: entriesBetween(period.from, period.to), version: dataVersion(), sub });
    const bad = failed.get(sub) ?? new Set<number>();
    failed.set(sub, bad);
    // The current year comes with the normal sync pull, unless its file is on Drive and never arrived.
    const years = yearsFor(period, knownYears()).filter((y) => y !== now || (fileIds[entriesFile(y)] && !lastSync[entriesFile(y)]));
    const want = years.filter((y) => retry || !bad.has(y));
    const known = years.filter((y) => bad.has(y));
    const data = read();
    const later = (want.length ? ensureYears(want).then((r) => r.missing, () => want) : Promise.resolve<number[]>([])).then((missing) => {
      for (const y of want) if (missing.includes(y)) bad.add(y); else bad.delete(y);
      // Sign-out closes the store while a download is still running.
      return { data: getDevice().sub === sub && getMeta() ? read() : data, missing: years.filter((y) => bad.has(y)) };
    });
    return { data, missing: known, later };
  }

  // LLD §6.1: resolves to the note to show under the buttons.
  export async function saveFile(name: string, blob: Blob, kind: 'pdf' | 'xlsx'): Promise<string> {
    try {
      const pick = (window as unknown as { showSaveFilePicker?: (o: object) => Promise<FileSystemFileHandle> }).showSaveFilePicker;
      if (pick) {
        const type = kind === 'pdf' ? { description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }
          : { description: 'Excel', accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] } };
        const w = await (await pick({ suggestedName: name, types: [type] })).createWritable();
        await w.write(blob);
        await w.close();
      } else { // Android TWA, Safari, Firefox
        const url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
      return t(kind === 'pdf' ? 'PDF saved.' : 'Excel file saved.');
    } catch (e) {
      const err = e as { name?: string; code?: unknown };
      return err.name === 'AbortError' ? t('Download cancelled.') : `${t('Could not save the file here')} (${err.code || err.name || 'error'}).`;
    }
  }

  export async function exportReport(kind: 'pdf' | 'xlsx', model: Model, ctx: ExportCtx): Promise<string> {
    let blob: Blob;
    try {
      blob = await (kind === 'pdf' ? makePdf : makeXlsx)(model, ctx);
    } catch (e) {
      if ((e as Error).name === 'LibLoadError')
        return t(`${kind === 'pdf' ? 'PDF' : 'Excel'} library did not load. Check your connection and reload.`);
      console.error(e);
      return `${t('Could not save the file here')} (build).`;
    }
    return saveFile(fileName(model, kind), blob, kind);
  }
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import type { Chart, ChartConfiguration } from 'chart.js';
  import { REPORT_TYPES, buildReport, chartSpecs, isEmpty, isGone, fmtFor, highlights, liveName, loanStatus, subOf, titleOf, type ChartId } from '../domain/reports.ts';
  import { isLive, isYm } from '../domain/budget.ts';
  import { isRealDate, loanState } from '../domain/entries.ts';
  import { localToday } from '../domain/fixed.ts';
  import { catLabel } from '../domain/settings.ts';
  import { getLang, money, names } from '../i18n/translate.ts';
  import { onRender } from '../main.ts';
  import type { Meta } from '../store/local.ts';
  import { chart, cssv } from '../ui/chart.ts';
  import { ic } from '../ui/ui.ts';

  let { meta }: { meta: Meta | null } = $props();

  // View state only (LLD §2), per account: App remounts the view on a theme or language change.
  function session(): ReportParams {
    const { sub } = getDevice();
    let p = settings.get(sub);
    if (!p) {
      const created: ReportParams = $state(defaultParams(localToday()));
      settings.set(sub, (p = created));
    }
    return p;
  }
  const s = session();

  const expenseCats = $derived((meta?.categories ?? []).filter((c) => isLive(c) && c.kind === 'expense'));
  // The Category report needs one category; a deleted one falls back.
  const params = $derived.by((): ReportParams => {
    const p = $state.snapshot(s) as ReportParams;
    const known = expenseCats.some((c) => c.id === p.catId);
    return { ...p, catId: known ? p.catId : p.type === 'category' ? (expenseCats[0]?.id ?? 'all') : 'all' };
  });

  let loaded = $state.raw<{ params: ReportParams; today: string; data: ReportData; missing: number[] }>();
  let busy = $state(false), note = $state('');
  let seq = 0;
  // Params and data travel together, so the model is never built from another period's entries.
  function load(p: ReportParams, retry: boolean) {
    if (!getMeta()) return; // signed out while the view is still mounted
    const mine = ++seq, today = localToday(), r = loadReportData(p, today, retry);
    loaded = { params: p, today, data: r.data, missing: r.missing };
    void r.later.then((x) => { if (mine === seq) loaded = { params: p, today, ...x }; });
  }
  const paramsKey = $derived(JSON.stringify(params));
  $effect(() => {
    void paramsKey;
    untrack(() => { note = ''; load(params, true); });
  });
  $effect(() => onRender(() => load(params, false)));

  const model = $derived(loaded ? buildReport(loaded.params, loaded.data, loaded.today) : null);
  const fmt = $derived(fmtFor(getLang()));
  const specs = $derived(model ? chartSpecs(model) : []);
  const loansType = $derived(model?.params.type === 'loans');
  const week = $derived(params.type === 'weekly' ? periodFor(params, localToday()) : null);
  const shown = $derived(!!model && (loansType || !isEmpty(model)));

  const name = (id: string | null | undefined) => catLabel(id ?? '', model!.categories);
  const greyed = (id: string | null | undefined) => (isGone(model!.categories, id) ? 'color:#5B6782' : undefined);
  const color = (id: string) => {
    const c = model!.categories.find((x) => x.id === id && isLive(x))?.color;
    return !c ? '#9AA4B8' : c.startsWith('--') ? cssv(c) : c;
  };
  const pct = (v: number, of: number) => (of ? Math.round((v / of) * 100) : 0) + '%';
  const total = (key: 'salary' | 'extra') => model!.per.reduce((n, m) => n + m[key], 0);
  const TONE = { settled: 'ok', overdue: 'late', pending: 'pen' };

  // LLD §6: an empty or invalid value never reaches the model; the last valid one stays.
  const inRange = (value: string) => +value.slice(0, 4) >= 2000 && +value.slice(0, 4) <= 2100;
  function pickMonth(key: 'ym' | 'fromYm' | 'toYm', value: string) {
    if (isYm(value) && inRange(value)) s[key] = value;
  }
  function pickDate(key: 'wk' | 'from' | 'to', value: string) {
    if (isRealDate(value) && inRange(value)) s[key] = value;
  }
  function pickYear(el: HTMLInputElement) {
    const year = el.value === '' ? +localToday().slice(0, 4) : Math.trunc(+el.value);
    s.year = Math.min(2100, Math.max(2000, year));
    el.value = String(s.year);
  }

  // Charts (ADR-009): destroyed and recreated on every new model. The paper is white in both themes.
  const INC = '#2FB380', SPENT = '#1240E0', SOFT = '#74A0FF', SAVE = '#F08C00', HOT = '#D61F4E', GRID = '#EEF1F7';
  const tick = { color: '#5B6782', font: { size: 10.5 } };
  const legend = { position: 'bottom' as const, labels: { color: '#33405C', usePointStyle: true, boxWidth: 7, font: { size: 10.5 } } };
  const scales = (stacked = false) => ({ x: { stacked, ticks: tick, grid: { display: false }, border: { color: GRID } },
    y: { stacked, ticks: tick, grid: { color: GRID }, border: { display: false } } });
  // Horizontal bars: money on x; y names its categories, or the shared builder would print them as money.
  const sideways = (stacked = false) => ({
    x: { stacked, ticks: { ...tick, callback: (v: number | string) => money(+v) }, grid: { color: GRID }, border: { display: false } },
    y: { stacked, grid: { display: false }, ticks: { ...tick,
      callback(this: { getLabelForValue(v: number): string }, v: number | string) { return this.getLabelForValue(+v); } } } });
  const opts = (extra: object = {}) => ({ maintainAspectRatio: false, animation: { duration: 800 }, plugins: { legend }, scales: scales(), ...extra });
  const doughnut = (labels: string[], data: number[], colors: string[]) => ({ type: 'doughnut',
    data: { labels, datasets: [{ data, backgroundColor: colors, borderWidth: 2, borderColor: '#fff' }] },
    options: { maintainAspectRatio: false, animation: { duration: 800 }, cutout: '64%', plugins: { legend: { ...legend, position: 'right' } } } });
  const bar = (label: string, data: number[], backgroundColor: string | string[], extra: object = {}) =>
    ({ label, data, backgroundColor, borderRadius: 6, maxBarThickness: 26, ...extra });
  const line = (label: string, data: number[], extra: object = {}) =>
    ({ type: 'line', label, data, borderColor: SAVE, backgroundColor: SAVE, tension: 0.3, borderWidth: 2.5, order: 1, ...extra });
  const together = { mode: 'index', intersect: false };

  function config(id: ChartId): object {
    const m = model!;
    if (id === 'pTrend') {
      if (!m.daily) return { type: 'bar', options: opts({ interaction: together }), data: { labels: m.per.map((p) => fmt.ym(p.ym)), datasets: [
        bar('Income', m.per.map((p) => p.income), INC, { order: 2 }), bar('Spent', m.per.map((p) => p.spent), SPENT, { order: 2 }),
        line('Saved', m.per.map((p) => p.saved), { pointRadius: 3.5 })] } };
      const days: string[] = [];
      for (let d = Date.parse(m.period.from); d <= Date.parse(m.period.to); d += 864e5) days.push(new Date(d).toISOString().slice(0, 10));
      const byDay = days.map((d) => m.exp.reduce((n, e) => n + (e.date === d ? e.amount : 0), 0));
      let run = 0;
      return { type: 'bar', data: { labels: days.map((d) => `${+d.slice(8)} ${names().mon[+d.slice(5, 7) - 1]}`), datasets: [
        bar('Spent that day', byDay, SPENT, { yAxisID: 'y', order: 2 }),
        line('Running total', byDay.map((v) => (run += v)), { yAxisID: 'y1', pointRadius: 0, fill: true, backgroundColor: SAVE + '22' })] },
        options: opts({ interaction: together, scales: { ...scales(),
          y1: { position: 'right', ticks: { ...tick, callback: (v: number) => money(v) }, grid: { display: false }, border: { display: false } } } }) };
    }
    if (id === 'pCat') return doughnut(m.cats.map((c) => name(c[0])), m.cats.map((c) => c[1]), m.cats.map((c) => color(c[0])));
    if (id === 'pMix') return doughnut(['Fixed', 'Needs', 'Wants'].map((x) => fmt.t(x)), [m.fixedSp, Math.max(0, m.needs), m.wants], [SPENT, SOFT, SAVE]);
    if (id === 'pRank') return { type: 'bar', data: { labels: m.rank.map((p) => `#${p.rank} ${fmt.ym(p.ym)}`),
      datasets: [bar('Spent', m.rank.map((p) => p.spent), m.rank.map((_, i) => (i ? SOFT : HOT)))] },
      options: opts({ indexAxis: 'y', plugins: { legend: { display: false } }, scales: sideways() }) };
    if (id === 'pStack') {
      const top = m.cats.slice(0, 5).map((c) => c[0]);
      return { type: 'bar', options: opts({ scales: scales(true) }), data: { labels: m.per.map((p) => fmt.ym(p.ym)), datasets: [
        ...top.map((c) => bar(name(c), m.per.map((p) => p.byCat[c] ?? 0), color(c))),
        bar('Others', m.per.map((p) => p.spent - top.reduce((n, c) => n + (p.byCat[c] ?? 0), 0)), '#CBD3E1')] } };
    }
    if (id === 'pDow') {
      const most = Math.max(...m.dow);
      return { type: 'bar', data: { labels: names().dow, datasets: [bar('Spent', m.dow, m.dow.map((v) => (v === most ? HOT : SOFT)))] },
        options: opts({ plugins: { legend: { display: false } } }) };
    }
    if (id === 'pBud') {
      const limits = m.budget!.limits, ids = Object.keys(limits).filter((c) => m.categories.some((x) => x.id === c && isLive(x) && x.kind === 'expense'));
      const spent = ids.map((c) => m.exp.reduce((n, e) => n + (e.catId === c ? e.amount : 0), 0));
      return { type: 'bar', data: { labels: ids.map(name), datasets: [bar('Budget', ids.map((c) => limits[c]), '#D9E2FF'),
        bar('Spent', spent, ids.map((c, i) => (spent[i] > limits[c] ? HOT : SPENT)))] }, options: opts({ indexAxis: 'y', scales: sideways() }) };
    }
    const l = m.loan;
    return { type: 'bar', data: { labels: ['Borrowed', 'Lent'].map((x) => fmt.t(x)),
      datasets: [bar('Settled', [l.repaid, l.got], INC), bar('Pending', [l.toPay, l.toGet], '#F7B32B')] },
      options: opts({ indexAxis: 'y', scales: sideways(true) }) };
  }

  // Attached to each canvas, so it runs once the canvas exists and again for every new model.
  const charts: Partial<Record<ChartId, Chart>> = {};
  const drawing = new Set<Promise<unknown>>();
  const draw = (id: ChartId) => (canvas: HTMLCanvasElement) => {
    let dead = false, made: Chart | undefined;
    const cfg = config(id) as ChartConfiguration;
    // The shared builder runs t() on dataset labels; category names are user text, so put them back ('Others' stays translated).
    const own = id === 'pStack' ? cfg.data.datasets.slice(0, -1).map((d) => d.label) : [];
    // A library that fails to load leaves the canvas empty; a late draw is thrown away.
    const done: Promise<unknown> = chart(canvas, cfg).then((c) => {
      if (!c || dead) return c?.destroy();
      if (own.length) { own.forEach((label, i) => (c.data.datasets[i].label = label)); c.update('none'); }
      charts[id] = made = c;
    }, () => {}).finally(() => drawing.delete(done));
    drawing.add(done);
    return () => {
      dead = true;
      made?.destroy();
      delete charts[id];
    };
  };

  async function exportFile(kind: 'pdf' | 'xlsx') {
    if (!model || busy) return;
    busy = true;
    note = '';
    while (drawing.size) await Promise.all(drawing);
    // Read after the wait, so tables and charts come from the same model.
    const m = model!;
    note = await exportReport(kind, m, { lang: getLang(), cur: meta?.prefs?.currency ?? '₹', profileName: meta?.profile?.name ?? '',
      today: m.today, charts: { ...charts } });
    busy = false;
  }
</script>

<div class="ph"><div><div class="eb">{fmt.t('Pick a report, preview it, download as PDF or Excel')}</div><h1 tabindex="-1">{fmt.t('Reports')}</h1></div></div>

<section class="g" style="align-items:start">
  <div class="card c4" style="display:flex;flex-direction:column;gap:14px">
    <h2>{fmt.t('Report settings')}</h2>
    <label class="f"><span class="lbl">{fmt.t('Report type')}</span><select class="in" aria-label={fmt.t('Report type')} bind:value={s.type}>
      {#each REPORT_TYPES as [type, label] (type)}<option value={type}>{fmt.t(label)}</option>{/each}</select></label>

    {#if s.type === 'monthly'}
      <label class="f"><span class="lbl">{fmt.t('Month')}</span><input class="in" type="month" value={s.ym} onchange={(e) => pickMonth('ym', e.currentTarget.value)}></label>
    {:else if s.type === 'weekly'}
      <label class="f"><span class="lbl">{fmt.t('Any day in the week')}</span><input class="in" type="date" value={s.wk} onchange={(e) => pickDate('wk', e.currentTarget.value)}></label>
      {#if week}<div class="mu" style="font-size:12.5px" data-week>{fmt.date(week.from)} – {fmt.date(week.to)}</div>{/if}
    {:else if s.type === 'multi'}
      <div class="fg">
        <label class="f"><span class="lbl">{fmt.t('From month')}</span><input class="in" type="month" value={s.fromYm} onchange={(e) => pickMonth('fromYm', e.currentTarget.value)}></label>
        <label class="f"><span class="lbl">{fmt.t('To month')}</span><input class="in" type="month" value={s.toYm} onchange={(e) => pickMonth('toYm', e.currentTarget.value)}></label>
      </div>
    {:else if s.type === 'yearly'}
      <label class="f"><span class="lbl">{fmt.t('Year')}</span><input class="in" type="number" min="2000" max="2100" value={s.year} onchange={(e) => pickYear(e.currentTarget)}></label>
    {:else if s.type !== 'loans'}
      <div class="fg">
        <label class="f"><span class="lbl">{fmt.t('From')}</span><input class="in" type="date" value={s.from} onchange={(e) => pickDate('from', e.currentTarget.value)}></label>
        <label class="f"><span class="lbl">{fmt.t('To')}</span><input class="in" type="date" value={s.to} onchange={(e) => pickDate('to', e.currentTarget.value)}></label>
      </div>
    {/if}

    {#if s.type !== 'multi' && s.type !== 'loans'}
      <label class="f"><span class="lbl">{fmt.t('Category')}</span><select class="in" aria-label={fmt.t('Category')} value={params.catId} onchange={(e) => (s.catId = e.currentTarget.value)}>
        {#if s.type !== 'category'}<option value="all">{fmt.t('All categories')}</option>{/if}
        {#each expenseCats as c (c.id)}<option value={c.id} data-nt>{c.name}</option>{/each}</select></label>
    {/if}
    {#if s.type !== 'loans'}
      <label class="li" style="justify-content:flex-start;gap:10px;padding:0"><input type="checkbox" bind:checked={s.tx} style="width:18px;height:18px">{fmt.t('Include all transactions')}</label>
    {/if}
    <div class="fg" style="grid-template-columns:1fr 1fr">
      <button class="btn pri" type="button" disabled={busy || !model} onclick={() => exportFile('pdf')}>{@html ic('down')}{fmt.t('PDF')}</button>
      <button class="btn" type="button" disabled={busy || !model} style="border-color:#2F9E44;color:#2F9E44" onclick={() => exportFile('xlsx')}>{@html ic('down')}{fmt.t('Excel')}</button>
    </div>
    <div class="mu" style="font-size:12.5px" aria-live="polite" data-note>{note || fmt.t('Excel has separate sheets for summary, statement, categories, entries and loans.')}</div>
  </div>

  <div class="c8" style="min-width:0">
    <div aria-live="polite">{#if loaded?.missing.length}<p class="am">{fmt.t('Some older entries are not on this device yet. Connect to the internet to include them.')}</p>{/if}</div>
    <div class="paper">
      {#if model}
        <div class="phd"><div><h3 data-nt>{titleOf(model, fmt)}</h3>
          <p data-nt>{subOf(model, fmt)} · {meta?.profile?.name ?? ''} · {fmt.t('generated')} {fmt.date(model.today)}</p></div>
          <b style="font-family:'Space Grotesk';font-size:18px" data-nt>PaisaFlow</b></div>

        {#if shown}
          <div class="pk">
            {#each loansType ? [['To receive', money(model.loan.toGet), '#6D3FD6'], ['To pay', money(model.loan.toPay), '#A75A00'],
              ['Net', money(model.loan.toGet - model.loan.toPay), ''], ['Lent in total', money(model.loan.lent), ''], ['Borrowed in total', money(model.loan.borrowed), '']]
              : [['Income', money(model.income), '#0A7A50'], ['Spent', money(model.spent), '#1240E0'], ['Saved', money(model.saved), model.saved >= 0 ? '#0A7A50' : '#B4183F'],
                ['Savings rate', model.rate + '%', ''], ['Fixed costs', money(model.fixedSp), ''], ['Avg spend / day', money(model.avgDay), '']] as [label, value, c] (label)}
              <div>{fmt.t(label)}<b style={c ? `color:${c}` : undefined}>{value}</b></div>
            {/each}
          </div>

          <div class="pg">
            {#each specs as [id, title, wide] (id)}
              <div class="pc" class:w2={wide}><h4>{fmt.t(title)}</h4><div class="pch">
                <!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
                <canvas {@attach draw(id)} role="img" aria-label={fmt.t(title)}></canvas></div></div>
            {/each}
          </div>

          <div><h4>{fmt.t('Highlights')}</h4><div class="hl">
            {#each highlights(model, money, fmt) as [label, value] (label)}<div><span>{label}</span><b data-nt>{value}</b></div>{/each}</div></div>

          {#if !loansType}
            {#if model.multiMonth}
              <div><h4>{fmt.t('Monthly statement')}</h4><div class="scroll"><table>
                <thead><tr><th>{fmt.t('Month')}</th><th class="r">{fmt.t('Rank')}</th><th class="r">{fmt.t('Salary')}</th><th class="r">{fmt.t('Extra')}</th>
                  <th class="r">{fmt.t('Fixed')}</th><th class="r">{fmt.t('Spent')}</th><th class="r">{fmt.t('Saved')}</th><th>{fmt.t('Top spend')}</th></tr></thead>
                <tbody>{#each model.per as p (p.ym)}
                  <tr><td style="white-space:nowrap">{fmt.ym(p.ym)}</td><td class="r">{p.rank ? '#' + p.rank : '—'}</td><td class="r num">{money(p.salary)}</td>
                    <td class="r num">{p.extra ? money(p.extra) : '—'}</td><td class="r num">{money(p.fixed)}</td><td class="r num">{money(p.spent)}</td>
                    <td class="r num" style="white-space:nowrap">{money(p.saved)} · {p.rate}%</td><td data-nt style={p.top ? greyed(p.top[0]) : undefined}>{p.top ? `${name(p.top[0])} · ${money(p.top[1])}` : '—'}</td></tr>
                {/each}</tbody>
                <tfoot><tr><td>{fmt.t('Total')}</td><td></td><td class="r">{money(total('salary'))}</td><td class="r">{money(total('extra'))}</td><td class="r">{money(model.fixedSp)}</td>
                  <td class="r">{money(model.spent)}</td><td class="r">{money(model.saved)}</td><td data-nt style={model.cats[0] ? greyed(model.cats[0][0]) : undefined}>{model.cats[0] ? name(model.cats[0][0]) : ''}</td></tr></tfoot>
              </table></div></div>
            {:else}
              {@const b = model.budget}
              <div><h4>{fmt.t('Category breakdown')}</h4><div class="scroll"><table>
                <thead><tr><th>{fmt.t('Category')}</th><th class="r">{fmt.t('Spent')}</th><th class="r">{fmt.t('Share')}</th>
                  {#if b}<th class="r">{fmt.t('Budget')}</th><th class="r">{fmt.t('Used')}</th>{/if}</tr></thead>
                <tbody>{#each model.cats as [id, v] (id)}
                  {@const lim = b?.limits[id] ?? 0}
                  <tr><td><span style="display:inline-flex;gap:8px;align-items:center"><i class="dot" style="background:{color(id)}"></i><span data-nt style={greyed(id)}>{name(id)}</span></span></td>
                    <td class="r num">{money(v)}</td><td class="r">{pct(v, model.spent)}</td>
                    {#if b}<td class="r num">{lim ? money(lim) : '—'}</td><td class="r" style={lim && v > lim ? 'color:#B4183F' : undefined}>{lim ? pct(v, lim) : '—'}</td>{/if}</tr>
                {/each}</tbody>
                <tfoot><tr><td>{fmt.t('Total')}</td><td class="r">{money(model.spent)}</td><td class="r">{pct(model.spent, model.spent)}</td>
                  {#if b}<td class="r">{money(b.spendLimit)}</td><td class="r">{pct(model.spent, b.spendLimit)}</td>{/if}</tr></tfoot>
              </table></div></div>
            {/if}
            {#if model.top5.length}
              <div><h4>{fmt.t('Top 5 one-off expenses')}</h4><div class="scroll"><table>
                <thead><tr><th>{fmt.t('Date')}</th><th>{fmt.t('Category')}</th><th>{fmt.t('Note')}</th><th class="r">{fmt.t('Amount')}</th></tr></thead>
                <tbody>{#each model.top5 as e (e.id)}<tr><td style="white-space:nowrap">{fmt.date(e.date)}</td><td data-nt style={greyed(e.catId)}>{name(e.catId)}</td><td data-nt>{e.note}</td><td class="r num">{money(e.amount)}</td></tr>{/each}</tbody>
              </table></div></div>
            {/if}
          {/if}

          {#if model.loans.length}
            <div><h4>{fmt.t('Loans: borrowed and lent')}</h4><div class="scroll"><table>
              <thead><tr><th>{fmt.t('Date')}</th><th>{fmt.t('Person')}</th><th>{fmt.t('Type')}</th><th class="r">{fmt.t('Amount')}</th><th>{fmt.t('Status')}</th></tr></thead>
              <tbody>{#each model.loans as e (e.id)}<tr><td style="white-space:nowrap">{fmt.date(e.date)}</td><td data-nt>{e.person || '—'}</td>
                <td>{fmt.t(e.kind === 'payable' ? 'Borrowed' : 'Lent')}</td><td class="r num">{money(e.amount)}</td>
                <td><span class="st {TONE[loanState(e, model.today)!]}">{loanStatus(e, model.today, fmt)}</span></td></tr>{/each}</tbody>
            </table></div></div>
          {:else if loansType}
            <div class="mu">{fmt.t('No loans yet.')}</div>
          {/if}

          {#if model.params.tx && !loansType && model.list.length}
            <div><h4>{fmt.t('Transactions')} ({model.list.length})</h4><div class="scroll" style="max-height:520px;overflow-y:auto"><table>
              <thead><tr><th>{fmt.t('Date')}</th><th>{fmt.t('Category')}</th><th>{fmt.t('Note')}</th><th>{fmt.t('Type')}</th><th class="r">{fmt.t('Amount')}</th></tr></thead>
              <tbody>{#each model.list as e (e.id)}<tr><td style="white-space:nowrap">{fmt.date(e.date)}</td><td data-nt style={greyed(e.catId)}>{name(e.catId)}</td><td data-nt>{e.note}</td>
                <td data-nt>{liveName(model.types, e.typeId, fmt)}</td><td class="r num">{money(e.amount)}</td></tr>{/each}</tbody>
            </table></div></div>
          {/if}
        {:else}
          <div class="mu" style="padding:20px 0">{fmt.t('No entries in this period.')}</div>
        {/if}
      {/if}
    </div>
  </div>
</section>
