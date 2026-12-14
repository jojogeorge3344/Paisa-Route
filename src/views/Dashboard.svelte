<!-- M2 S4 Dashboard (M2-LLD §4, ADR-009). Read-only; all maths in domain/dashboard.ts. -->
<script module lang="ts">
  import type { Chart } from 'chart.js';
  import type { Filter } from '../domain/dashboard.ts';

  // ADR-009: charts are destroyed and recreated on every redraw and on leaving S4.
  export const charts: Record<'cCat' | 'cTrend', Chart | undefined> = { cCat: undefined, cTrend: undefined };
  export function destroyCharts() {
    for (const k of ['cCat', 'cTrend'] as const) {
      charts[k]?.destroy();
      charts[k] = undefined;
    }
  }

  // DSH-01: view memory only, per signed-in account. Kept here because App remounts the view on a theme or language change.
  // pending / failed / loaded: years asked of sync.ensureYears this session (DP §6.4); done counts finished requests.
  type Session = { f: Filter; pending: number[]; failed: number[]; loaded: number[]; done: number };
  const sessions = new Map<string, Session>();
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { entriesFile } from '../config.ts';
  import { byCategory, budgetUsage, fixedComingUp, hasData, insights, kpis, loans, normFilter, periodOf, sampleData, select, trend, yearOptions,
    yearsOf, type Insight, type LoanSummary } from '../domain/dashboard.ts';
  import { budgetFor, isYm } from '../domain/budget.ts';
  import { normaliseStatus } from '../domain/entries.ts';
  import { localToday } from '../domain/fixed.ts';
  import { catLabel } from '../domain/settings.ts';
  import { t, money, ymLabel, dLabel, names } from '../i18n/translate.ts';
  import { dataVersion, entriesBetween, getDevice, getEntry, getMeta, knownYears, putEntry, putRecord, type Meta } from '../store/local.ts';
  import { ensureYears, on } from '../store/sync.ts';
  import { onRender } from '../main.ts';
  import { ic, toast } from '../ui/ui.ts';
  import { chart, cssv } from '../ui/chart.ts';
  import Pill from '../ui/Pill.svelte';
  import EmptyState from '../ui/EmptyState.svelte';

  let { meta }: { meta: Meta | null } = $props();

  function sessionFor(sub: string, m: Meta | null): Session {
    let s = sessions.get(sub);
    if (!s) {
      const created: Session = $state({ f: normFilter({}, localToday(), m), pending: [], failed: [], loaded: [], done: 0 });
      sessions.set(sub, (s = created));
    }
    return s;
  }
  // svelte-ignore state_referenced_locally
  const s = sessionFor(getDevice().sub, meta);

  // Entries are read once per visit and again on a local change (render tick); a filter change never reads (DSH-09).
  const read = () => {
    const today = localToday(), now = +today.slice(0, 4), file = entriesFile(now), { fileIds, lastSync } = getDevice();
    // The current year is not loaded while its Drive file has never synced here, e.g. a failed restore (OP-M2-13).
    return { version: dataVersion(), today, known: knownYears(), loaded: !fileIds[file] || lastSync[file] ? [now] : [],
      all: entriesBetween('0000-01-01', '9999-12-31').map(normaliseStatus) };
  };
  let data = $state.raw(read());
  // Sign-out closes the database while this view is still mounted; meta is null from then on.
  const reread = () => { if (getMeta()) data = read(); };
  let busy = $state(false); // sample load: ~200 writes, recompute once at the end
  $effect(() => onRender(() => {
    if (busy || !getMeta()) return;
    data = read();
    loadYears();
  }));
  // A pull that brings nothing new emits no change, only the status (lastSync is not reactive).
  $effect(() => on('status', (st) => { if (st.state === 'saved' && !busy && !data.loaded.length) reread(); }));

  const m = $derived<Meta>(meta ?? { types: [], categories: [], fixed: [], budgets: [] });
  const nf = $derived(normFilter(s.f, data.today, m));
  const period = $derived(periodOf(nf));
  const label = $derived(nf.mode === 'month' ? ymLabel(nf.ym) : nf.mode === 'year' ? nf.year : `${dLabel(period[0])} – ${dLabel(period[1])}`);
  const sel = $derived(select(data.all, nf));
  const kpi = $derived(kpis(sel));
  const receive = $derived(loans(data.all, 'receivable', data.today));
  const pay = $derived(loans(data.all, 'payable', data.today));
  const rows = $derived(byCategory(sel, m.categories));
  const series = $derived(trend(sel, nf));
  const usage = $derived(budgetUsage(m, data.all, sel, nf));
  const coming = $derived(fixedComingUp(m, data.all, data.today, getEntry));
  const cards = $derived(insights({ f: nf, all: data.all, sel, cats: rows, usage, categories: m.categories,
    plan: nf.mode === 'month' ? budgetFor(m, data.all, nf.ym) : null, fmt: { money, ym: ymLabel, day: dLabel } }, data.today));
  const years = $derived(yearOptions(data.all, data.known, data.today));
  const cats = $derived(m.categories.filter((c) => !c.deleted));
  const types = $derived(m.types.filter((x) => !x.deleted));
  const catById = $derived(new Map(cats.map((c) => [c.id, c])));

  const empty = $derived(!hasData(data.all, data.known, [...data.loaded, ...s.loaded]));

  // The shown period, plus every older year for the loan totals (OP-M2-2), never the current one (the sync pull gets it). A failed year waits for a filter change.
  function loadYears(retry = false) {
    const shown = yearsOf(period).map(Number), now = +data.today.slice(0, 4);
    const want = data.known.filter((y) => y !== now && (y < now || shown.includes(y))
      && !s.loaded.includes(y) && !s.pending.includes(y) && (retry || !s.failed.includes(y)));
    if (!want.length) return;
    s.pending.push(...want);
    s.failed = s.failed.filter((y) => !want.includes(y));
    void ensureYears(want).then((r) => r.missing, () => want).then((missing) => {
      s.pending = s.pending.filter((y) => !want.includes(y));
      s.failed.push(...missing);
      s.loaded.push(...want.filter((y) => !missing.includes(y)));
      s.done++;
    });
  }
  let mounted = false;
  $effect(() => {
    void [s.f.mode, s.f.ym, s.f.from, s.f.to, s.f.year, s.f.type, s.f.cats.join()];
    untrack(() => loadYears(mounted));
    mounted = true;
  });
  // Re-read when a request brought data in: a sync 'change' may be deferred while an input has focus, or absent.
  $effect(() => {
    void s.done;
    untrack(() => { if (dataVersion() !== data.version) reread(); });
  });

  // §4.3 (DSH-08): re-check, then per-record writes; what was written before a failure stays.
  async function loadSample() {
    busy = true;
    try {
      const fresh = read();
      if (!hasData(fresh.all, fresh.known, [...fresh.loaded, ...s.loaded])) {
        const sample = sampleData(fresh.today, m);
        for (const f of sample.fixed) await putRecord('fixed', f);
        for (const e of sample.entries) await putEntry(e);
        toast('Sample data loaded');
      }
    } catch {
      toast("Couldn't save. Try again.");
    }
    busy = false;
    reread();
  }

  const monthName = (ym: string) => `${names().mon[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
  const color = (c: string) => (c.startsWith('--') ? `var(${c})` : c);

  function toggleCat(id: string) {
    s.f.cats = nf.cats.includes(id) ? nf.cats.filter((x) => x !== id) : [...nf.cats, id];
  }
  function pickDate(key: 'from' | 'to', value: string) {
    if (value && value < '1000') return; // a half-typed year must not swap the two boxes under the cursor
    s.f[key] = value;
    // FRD §5: swap the boxes once "To" is chosen; "From" alone may still be followed by a new "To" (normFilter swaps the figures).
    if (key === 'to' && value && s.f.from > value) [s.f.from, s.f.to] = [value, s.f.from];
  }
  // Firefox and desktop Safari show type=month as a text box; anything but YYYY-MM or empty is put back.
  function pickMonth(el: HTMLInputElement) {
    if (!el.value || isYm(el.value)) s.f.ym = el.value;
    else el.value = s.f.ym;
  }
  // A cleared input already counts as its default; show it once the user leaves the field.
  const refill = () => { for (const k of ['ym', 'from', 'to'] as const) s.f[k] ||= nf[k]; };

  let trendCanvas: HTMLCanvasElement, catCanvas: HTMLCanvasElement;
  $effect(() => {
    void [meta?.prefs?.theme, meta?.prefs?.lang];
    const bar = { borderRadius: 8, maxBarThickness: 26, order: 2 };
    const labels = series.labels.map((k) => series.unit === 'day' ? dLabel(k) : nf.mode === 'year' ? names().mon[+k.slice(5, 7) - 1] : monthName(k));
    const draws = [
      ['cTrend', trendCanvas, { type: 'bar', data: { labels, datasets: [
        { label: 'Income', data: series.income, backgroundColor: cssv('--green'), ...bar },
        { label: 'Spent', data: series.spent, backgroundColor: cssv('--pri'), ...bar },
        { type: 'line', label: 'Saved', data: series.saved, borderColor: '#F08C00', backgroundColor: '#F08C00', tension: 0.35, pointRadius: 3,
          borderWidth: 2.5, order: 1 }] },
        options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
          plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8 } } },
          scales: { y: {}, x: { grid: { display: false } } } } }],
      ['cCat', catCanvas, { type: 'doughnut', data: { labels: rows.map((r) => r.name), datasets: [{ data: rows.map((r) => r.amount),
        backgroundColor: rows.map((r) => (r.color.startsWith('--') ? cssv(r.color) : r.color)), borderWidth: 3, borderColor: cssv('--card'), hoverOffset: 8 }] },
        options: { maintainAspectRatio: false, cutout: '70%', plugins: { legend: { display: false } } } }],
    ] as const;
    let dead = false;
    for (const [key, canvas, cfg] of draws)
      // A library that fails to load leaves the canvas empty (LLD §5); a late draw is thrown away.
      chart(canvas, cfg as never).then((c) => { if (dead) c?.destroy(); else if (c) charts[key] = c; }, () => {});
    return () => { dead = true; destroyCharts(); };
  });

  const note = (l: LoanSummary) => !l.next ? t('{count} open', { count: l.count })
    : t(l.next.overdue ? '{count} open · overdue {date}' : '{count} open · due {date}', { count: l.count, date: dLabel(l.next.due) });

  const ICONS: Record<Insight['kind'], [string, string]> = { over: ['warn', '#E03131'], top: ['wallet', '#1240E0'], fixed: ['repeat', '#1240E0'],
    savings: ['save', '#2F9E44'], near: ['info', '#F08C00'], owes: ['in', '#7048E8'], oneoff: ['bolt', '#D6336C'] };
  const MODES = [['month', 'Month'], ['range', 'Date range'], ['year', 'Year']] as const;
</script>

<div class="ph"><h1 tabindex="-1">{t('Dashboard')}</h1></div>

<div aria-live="polite">
  {#each s.pending as y (y)}<p class="mu">{t('Loading {year}…', { year: y })}</p>{/each}
  {#each s.failed as y (y)}<p class="rd">{t("Couldn't load {year} — showing data on this device", { year: y })}</p>{/each}
</div>

{#if empty}
  <section class="card" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;border-color:var(--pri2);margin-bottom:18px">
    <span class="ic" style="--c:#1240E0">{@html ic('info')}</span>
    <div style="flex:1;min-width:220px"><b>{t('Your account has no data yet')}</b>
      <div class="mu" style="font-size:13.5px">{t('Add entries in the Financial Tracker, or load sample data to explore.')}</div></div>
    <button class="btn pri" type="button" disabled={busy} onclick={loadSample}>{t('Load sample data')}</button>
  </section>
{/if}

<section class="card" style="display:flex;flex-direction:column;gap:14px">
  <div class="fg">
    <div class="f"><span class="lbl" id="viewBy">{t('View by')}</span><div class="seg" role="group" aria-labelledby="viewBy">
      {#each MODES as [mode, name] (mode)}
        <button type="button" class:on={nf.mode === mode} aria-pressed={nf.mode === mode} onclick={() => (s.f.mode = mode)}>{t(name)}</button>
      {/each}</div></div>
    {#if nf.mode === 'month'}
      <label class="f"><span class="lbl">{t('Month')}</span><input class="in" type="month" value={s.f.ym}
        onchange={(e) => pickMonth(e.currentTarget)} onblur={refill}></label>
    {:else if nf.mode === 'range'}
      <label class="f"><span class="lbl">{t('From')}</span><input class="in" type="date" value={s.f.from}
        onchange={(e) => pickDate('from', e.currentTarget.value)} onblur={refill}></label>
      <label class="f"><span class="lbl">{t('To')}</span><input class="in" type="date" value={s.f.to}
        onchange={(e) => pickDate('to', e.currentTarget.value)} onblur={refill}></label>
    {:else}
      <label class="f"><span class="lbl">{t('Year')}</span><select class="in" aria-label={t('Year')} value={nf.year} onchange={(e) => (s.f.year = e.currentTarget.value)}>
        {#each years as y (y)}<option value={y}>{y}</option>{/each}</select></label>
    {/if}
    <label class="f"><span class="lbl">{t('Type')}</span><select class="in" aria-label={t('Type')} value={nf.type} onchange={(e) => (s.f.type = e.currentTarget.value)}>
      <option value="all">{t('All types')}</option>
      {#each types as x (x.id)}<option value={x.id} data-nt>{x.name}</option>{/each}</select></label>
  </div>
  <div class="chips wrap">
    <button type="button" class="chip" class:on={!nf.cats.length} aria-pressed={!nf.cats.length} onclick={() => (s.f.cats = [])}>{t('All categories')}</button>
    {#each cats as c (c.id)}
      <button type="button" class="chip" class:on={nf.cats.includes(c.id)} aria-pressed={nf.cats.includes(c.id)} data-nt
        onclick={() => toggleCat(c.id)}>{c.name}</button>
    {/each}
  </div>
</section>

<section class="k3" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin:18px 0">
  {#each [['Income', kpi.income, 'gr', label], ['Spent', kpi.spent, '', label],
    ['Saved', kpi.saved, kpi.saved < 0 ? 'rd' : 'gr', `${t('Savings rate')} ${kpi.rate}%`]] as [name, value, cls, sub] (name)}
    <div class="card kpi" data-kpi={name}><div class="top"><span class="lbl">{t(String(name))}</span></div>
      <div class="v num {cls}">{money(+value)}</div><div class="n">{sub}</div></div>
  {/each}
  {#each [['To receive', receive, 'vi'], ['To pay', pay, 'am']] as const as [name, l, cls] (name)}
    <div class="card kpi" data-kpi={name}><div class="top"><span class="lbl">{t(name)}</span></div>
      <div class="v num {cls}">{money(l.total)}</div><div class="n" class:rd={l.next?.overdue}>{note(l)}</div></div>
  {/each}
</section>

<section class="g">
  <div class="card c8" data-trend><div class="ch"><div><h2>{t('Income vs spending')}</h2>
    <p>{series.unit === 'day' ? t('Day by day') : nf.mode === 'year' ? t('Month by month, {year}', { year: nf.year }) : t('Month by month')}</p></div></div>
    <!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
    <div style="position:relative;height:280px"><canvas bind:this={trendCanvas} role="img" aria-label={t('Income and spending over time')}></canvas></div>
  </div>
  <div class="card c4"><div class="ch"><div><h2>{t('Spending by category')}</h2><p>{label}</p></div></div>
    <!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
    <div style="position:relative;height:200px"><canvas bind:this={catCanvas} role="img" aria-label={t('Spending by category')}></canvas></div>
    <div data-legend style="margin-top:12px">
      {#each rows.slice(0, 7) as r (r.catId)}
        <div class="li" style="padding:4px 0;font-size:13px"><span style="display:flex;gap:8px;align-items:center">
          <i class="dot" style="background:{color(r.color)}"></i><span data-nt>{r.name}</span></span>
          <span class="num">{money(r.amount)} <span class="mu">· {r.pct}%</span></span></div>
      {:else}<EmptyState text="No spending" />{/each}
    </div>
  </div>
</section>

<section class="g" style="margin-top:18px">
  <div class="card c7" data-budget><div class="ch"><div><h2>{t('Budget used by category')}</h2>
    {#if usage}<p>{t('Salary {salary} · fixed {fixed} · flexible {flexible}',
      { salary: money(usage.sub.salary), fixed: money(usage.sub.fixed), flexible: money(usage.sub.flexible) })}</p>{/if}</div></div>
    {#if usage}
      <div style="display:flex;flex-direction:column;gap:14px">
        {#each usage.rows as r (r.catId)}
          {@const own = catById.get(r.catId)?.color ?? 'var(--pri)'}
          <div data-usage={r.catId}><div class="li" style="padding:0 0 6px;font-size:13.5px"><span style="display:flex;gap:8px;align-items:center">
            <i class="dot" style="background:{own}"></i><span data-nt>{catLabel(r.catId, m.categories)}</span>
            {#if r.fixed}<Pill text={t('Fixed')} tone="b" />{/if}</span>
            <span class="num {r.over ? 'rd' : r.near ? 'am' : 'mu'}">{money(r.spent)} / {money(r.limit)} · {r.pct}%</span></div>
            <div class="bar"><i style="width:{Math.min(r.pct, 100)}%;background:{r.over ? 'var(--red)' : r.near ? 'var(--amber)' : own}"></i></div></div>
        {/each}
      </div>
    {:else}<EmptyState text="Switch to Month view to compare spending with budget limits." />{/if}
  </div>
  <div class="card c5"><div class="ch"><h2>{t('Smart insights')}</h2></div>
    <div style="display:flex;flex-direction:column;gap:10px">
      {#each cards as c, i (i)}
        <div class="ins"><span class="ic" style="--c:{ICONS[c.kind][1]}">{@html ic(ICONS[c.kind][0], 15)}</span>
          <div data-nt><b>{t(c.title.key, c.title.vars)}</b><br>{t(c.text.key, c.text.vars)}</div></div>
      {:else}<EmptyState text="No insights yet" />{/each}
    </div>
  </div>
</section>

{#if coming.length}
  <section class="card" data-coming style="margin-top:18px"><div class="ch"><h2>{t('Fixed, coming up')}</h2>
    <button class="btn sm" type="button" onclick={() => (location.hash = '#settings/fixed')}>{t('Manage')}</button></div>
    {#each coming as c (c.fixed.id)}
      <div class="li"><span><span data-nt>{c.fixed.name}</span>{' '}<span class="mu" style="font-size:12px">{t('auto-adds on')} {dLabel(c.date)}</span></span><b class="num">{money(c.fixed.amount)}</b></div>
    {/each}
  </section>
{/if}

<section class="g" style="margin-top:18px">
  {#each [['receivable', 'To receive', receive, 'vi', 'Nothing to receive'], ['payable', 'To pay', pay, 'am', 'Nothing to pay']] as const as [kind, title, l, cls, none] (kind)}
    <div class="card c6" data-loans={kind}><div class="ch"><h2 class={cls}>{t(title)}</h2></div>
      {#each l.list as r (r.id)}
        <div class="li"><span><span data-nt>{r.person}</span>{#if r.due}{' '}<span class={r.state === 'overdue' ? 'rd' : 'mu'} style="font-size:12px">· {t(r.state === 'overdue' ? 'overdue' : 'due')} {dLabel(r.due)}</span>{/if}</span>
          <b class="num">{money(r.amount)}</b></div>
      {:else}<EmptyState text={none} />{/each}
    </div>
  {/each}
</section>
