<!-- M4 S6 Financial Tracker (M4-LLD §5, §6; mockup VIEWS.tracker). Rules live in domain/entries.ts and domain/fixed.ts. -->
<script lang="ts">
  import { t, money, ymLabel, dLabel, names } from '../i18n/translate.ts';
  import { deleteEntry, entriesBetween, getEntry, moveEntry, putEntry, type Entry, type Meta } from '../store/local.ts';
  import { toast, ic, confirmDialog } from '../ui/ui.ts';
  import { go, onRender } from '../main.ts';
  import EmptyState from '../ui/EmptyState.svelte';
  import { applyEdit, buildEntry, categoriesForType, filterEntries, groupByDay, loanLists, loanState, loanTotals, monthTotals, normaliseStatus, validateEntry, ymOf,
    type EntryForm } from '../domain/entries.ts';
  import { localToday, pad, upcomingFixed } from '../domain/fixed.ts';
  import { daysInMonth } from '../domain/budget.ts';
  import { catLabel } from '../domain/settings.ts';

  let { meta }: { route: string; meta: Meta | null } = $props();

  // getMeta() keeps its reference when only entries change, so follow the app's render tick for entries.
  let v = $state(0);
  $effect(() => onRender(() => v++));
  const today = $derived.by(() => { void v; return localToday(); });

  const start = localToday();
  let ym = $state(ymOf(start));
  let day = $state(start);
  let filter = $state({ typeId: '', catId: '', q: '' });
  let editId = $state<string | null>(null);

  const types = $derived((meta?.types ?? []).filter((x) => !x.deleted));
  const cats = $derived((meta?.categories ?? []).filter((c) => !c.deleted));
  const catById = $derived(new Map(cats.map((c) => [c.id, c])));
  const typeById = $derived(new Map(types.map((x) => [x.id, x])));
  const defaultType = () => (meta?.types.some((x) => x.id === 't-exp' && !x.deleted) ? 't-exp' : types[0]?.id ?? '');

  // The draft lives in $state, never derived from meta, so a sync re-render cannot clobber it.
  function blank(date: string): EntryForm {
    const typeId = defaultType();
    return { typeId, date, catId: categoriesForType(meta, typeId)[0]?.id ?? '', person: '', due: '', note: '', amount: '' };
  }
  let form = $state(blank(start));
  const formCats = $derived(categoriesForType(meta, form.typeId));
  const formKind = $derived(typeById.get(form.typeId)?.kind);
  function onType(id: string) { form.typeId = id; form.catId = categoriesForType(meta, id)[0]?.id ?? ''; }

  // Every read is normalised first, so a restored 'pending' loan still counts as open (OP-M4-1).
  const allLive = $derived.by(() => { void v; return entriesBetween('0000-01-01', '9999-12-31').map(normaliseStatus); });
  const monthAll = $derived(allLive.filter((e) => ymOf(e.date) === ym));
  const totals = $derived(monthTotals(monthAll, allLive, today));
  const shown = $derived(filterEntries(monthAll, filter, cats));
  const groups = $derived(groupByDay(shown));
  const hasDay = $derived(new Set(monthAll.map((e) => e.date)));
  const loans = $derived(loanLists(allLive, today));
  const lt = $derived(loanTotals(allLive));
  const upcoming = $derived(upcomingFixed(meta, monthAll, ym, today, getEntry));

  const dow = (d: string) => names().dow[(new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)).getDay() + 6) % 7];
  const lead = $derived((new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1).getDay() + 6) % 7);
  const days = $derived(Array.from({ length: daysInMonth(ym) }, (_, i) => `${ym}-${pad(i + 1)}`));
  const dYear = (d: string) => `${dLabel(d)} ${d.slice(0, 4)}`;

  function setMonth(step: number) {
    const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + step, 1);
    ym = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    const d2 = ym === ymOf(today) ? today : ym + '-01';
    if (editId) day = d2; // browsing months must not move the entry being edited
    else pick(d2);
  }
  function pick(d: string) { day = d; form.date = d; }

  const FIELD: Record<string, string> = { 'Pick a date': 'f-date', 'Pick a category': 'f-cat', 'Enter a name': 'f-person',
    'Enter an amount': 'f-amount', 'Note can be up to 120 characters': 'f-note' };

  // LLD §6: first error toasts, its field gets focus, every input is kept. A failed write keeps the input too (D-30).
  async function submit(e: SubmitEvent) {
    e.preventDefault(); // CSP form-action 'none': never a native post
    const err = validateEntry(form, meta);
    if (err) { toast(err); document.getElementById(FIELD[err])?.focus(); return; }
    const old = editId ? getEntry(editId) : undefined;
    let rec: Entry;
    try {
      if (old && !old.deleted) {
        const r = applyEdit(normaliseStatus(old), form, meta);
        rec = r.put;
        await (r.deleteId ? moveEntry(old, r.put) : putEntry(r.put)); // ADR-011: a year move tombstones the old id
      } else {
        rec = buildEntry(form, meta);
        await putEntry(rec);
      }
    } catch { return toast("Couldn't save. Try again."); }
    toast(old ? 'Entry updated' : 'Entry added');
    editId = null;
    ym = ymOf(rec.date);
    day = rec.date;
    form = blank(rec.date);
  }

  function edit(e: Entry) {
    editId = e.id;
    form = { typeId: e.typeId ?? '', date: e.date, catId: e.catId ?? '', person: e.person ?? '', due: e.due ?? '', note: e.note ?? '',
      amount: String(e.amount) };
    document.getElementById('f-amount')?.scrollIntoView?.({ block: 'center' });
  }
  function cancelEdit() { editId = null; form = blank(day); }

  // OP-M4-11: a fixed entry gets the "this month only" warning; delete writes a tombstone (ADR-018).
  async function remove(e: Entry) {
    const ok = await confirmDialog({ title: 'Delete entry', confirmText: 'Delete',
      body: e.fixedId ? 'Delete this fixed entry for this month only? It will not be added again for this month.' : 'Delete this entry?' });
    if (!ok) return;
    try { await deleteEntry(e.id); } catch { return toast("Couldn't save. Try again."); }
    if (editId === e.id) cancelEdit();
    toast('Entry deleted');
  }

  // LLD §5 Mark settled (WF-04): stamped write; the toast names the direction.
  async function settle(e: Entry) {
    try { await putEntry({ ...e, status: 'settled', settledOn: localToday() }); } catch { return toast("Couldn't save. Try again."); }
    toast(e.kind === 'receivable' ? 'Marked as received today' : 'Marked as paid today');
  }

  const kcls = (k?: string) => (k === 'receivable' ? 'vi' : k === 'payable' ? 'am' : k === 'income' ? 'gr' : '');
  const sign = (k?: string) => (k === 'income' ? '+' : k === 'expense' ? '−' : '');
  function loanText(e: Entry): { text: string; red: boolean } | null {
    const s = loanState(e, today);
    if (!s) return null;
    if (s === 'settled') return { text: `${t('Settled on')} ${e.settledOn ? dYear(e.settledOn) : ''}`.trim(), red: false };
    if (!e.due) return { text: t('Pending'), red: false };
    return { text: `${t(s === 'overdue' ? 'overdue' : 'due')} ${dYear(e.due)}`, red: s === 'overdue' };
  }
</script>

<div class="ph"><div><div class="eb">{t('Add and review every rupee')}</div><h1 tabindex="-1">{t('Financial Tracker')}</h1></div></div>

<section class="k3" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));margin-bottom:18px" aria-label={t('Financial Tracker')}>
  {#each [['Income', totals.income, 'gr'], ['Spent', totals.spent, ''], ['To receive', totals.toReceive, 'vi'], ['To pay', totals.toPay, 'am']] as [label, val, c] (label)}
    <div class="card kpi" data-total={label}><div class="top"><span class="lbl">{t(String(label))}</span></div><div class="v num cu {c}">{money(+val)}</div></div>
  {/each}
</section>

<section class="g" style="align-items:start">
  <div class="c4" style="display:flex;flex-direction:column;gap:18px">
    <div class="card"><div class="ch" style="margin-bottom:6px">
      <button class="btn ib" type="button" aria-label={t('Previous month')} onclick={() => setMonth(-1)}>{@html ic('left')}</button>
      <h2>{ymLabel(ym)}</h2>
      <button class="btn ib" type="button" aria-label={t('Next month')} onclick={() => setMonth(1)}>{@html ic('right')}</button></div>
      <div class="cal">
        {#each names().dow as d (d)}<span class="wd">{d}</span>{/each}
        {#each Array(lead) as _, i (i)}<span></span>{/each}
        {#each days as d, i (d)}
          <button type="button" class="day" class:on={d === day} class:has={hasDay.has(d)} class:today={d === today} class:fut={d > today}
            aria-pressed={d === day} aria-current={d === today ? 'date' : undefined} onclick={() => pick(d)}>{i + 1}<i></i></button>
        {/each}
      </div>
      <div class="mu" style="font-size:12px;margin-top:10px">{t('Dot = day has entries. Pick a date to add an entry for it.')}</div></div>

    <form class="card" id="entryForm" novalidate style="display:flex;flex-direction:column;gap:12px" onsubmit={submit}>
      <div class="ch" style="margin:0"><h2>{t(editId ? 'Edit entry' : 'Add entry')}</h2>{#if form.date}<span class="pill p-b">{dLabel(form.date)}</span>{/if}</div>
      <label class="f"><span class="lbl">{t('Type')}</span>
        <select class="in" id="f-type" value={form.typeId} onchange={(e) => onType(e.currentTarget.value)}>
          {#each types as x (x.id)}<option value={x.id} data-nt>{x.name}</option>{/each}</select></label>
      <label class="f"><span class="lbl">{t('Date')}</span><input class="in" id="f-date" type="date" bind:value={form.date}></label>
      <label class="f"><span class="lbl">{t('Category')}</span>
        <select class="in" id="f-cat" bind:value={form.catId}>
          {#each formCats as c (c.id)}<option value={c.id} data-nt>{c.name}</option>{:else}<option value="">{t('No categories for this type — add one in Settings')}</option>{/each}
        </select></label>
      {#if formKind === 'receivable' || formKind === 'payable'}
        <div class="fg">
          <label class="f"><span class="lbl">{t(formKind === 'receivable' ? 'Who owes you' : 'Whom you owe')}</span>
            <input class="in" id="f-person" bind:value={form.person} placeholder={t('Name')}></label>
          <label class="f"><span class="lbl">{t('Due date')}</span><input class="in" id="f-due" type="date" bind:value={form.due}></label>
        </div>
      {/if}
      <label class="f"><span class="lbl">{t('Note')}</span>
        <input class="in" id="f-note" maxlength="120" bind:value={form.note} placeholder={t('e.g. Dinner with family')}></label>
      <label class="f"><span class="lbl">{t('Amount')} ({meta?.prefs?.currency ?? '₹'})</span>
        <input class="in num" id="f-amount" type="number" min="1" step="1" inputmode="numeric" placeholder="0" style="font-size:22px"
          value={form.amount} oninput={(e) => (form.amount = e.currentTarget.value)}></label>
      <div style="display:flex;gap:10px"><button class="btn pri" type="submit" style="flex:1">{t(editId ? 'Save changes' : 'Add entry')}</button>
        {#if editId}<button class="btn" type="button" onclick={cancelEdit}>{t('Cancel')}</button>{/if}</div>
    </form>

    {#if upcoming.length}
      <div class="card"><div class="ch"><h2>{t('Fixed, coming up')}</h2>
        <button class="btn sm" type="button" onclick={() => go('#settings/fixed')}>{t('Manage')}</button></div>
        {#each upcoming as u (u.fixed.id)}
          {@const c = catById.get(u.fixed.catId)}
          <div class="li"><span style="display:flex;gap:10px;align-items:center">
            <span class="ic" style="--c:{c?.color ?? 'var(--mute)'}" data-nt>{Array.from(c?.name ?? '?')[0]}</span>
            <span><b style="font-weight:600" data-nt>{u.fixed.name}</b><br>
              <span class="mu" style="font-size:12px">{t('auto-adds on')} {dLabel(u.date)}</span></span></span>
            <b class="num">{money(u.fixed.amount)}</b></div>
        {/each}
      </div>
    {/if}
  </div>

  <div class="card c8"><div class="ch"><div><h2>{t('All entries')} · {ymLabel(ym)}</h2>
    <p>{monthAll.length} {t('entries')} · {dLabel(day)} {t('highlighted')} · {t('fixed expenses are added automatically')}</p></div></div>
    <div class="filters" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
      <select class="in" aria-label={t('Type')} bind:value={filter.typeId} style="flex:1;min-width:120px">
        <option value="">{t('All types')}</option>{#each types as x (x.id)}<option value={x.id} data-nt>{x.name}</option>{/each}</select>
      <select class="in" aria-label={t('Category')} bind:value={filter.catId} style="flex:1;min-width:120px">
        <option value="">{t('All categories')}</option>{#each cats as c (c.id)}<option value={c.id} data-nt>{c.name}</option>{/each}</select>
      <input class="in" type="search" aria-label={t('Search')} placeholder={t('Search')} bind:value={filter.q} style="flex:2;min-width:140px">
    </div>
    {#each groups as g (g.date)}
      <div class="dg"><span>{dLabel(g.date)} · {dow(g.date)}{g.date === today ? ` · ${t('Today')}` : ''}</span><span>{g.spent ? `${t('Spent')} ${money(g.spent)}` : ''}</span></div>
      {#each g.entries as e (e.id)}
        {@const c = catById.get(e.catId ?? '')}
        {@const s = loanText(e)}
        <div class="er" class:erh={e.date === day} data-id={e.id}>
          <span class="ic" style="--c:{c?.color ?? 'var(--mute)'}" data-nt>{Array.from(c?.name ?? '?')[0]}</span>
          <div class="em"><b><span data-nt>{catLabel(e.catId ?? '', cats)}</span>
            {#if e.fixedId}<span class="pill p-b" style="font-size:10.5px;padding:1px 7px">{t('Fixed')}</span>{/if}</b>
            <span>{#if e.note}<span data-nt>{e.note}</span>{/if}{#if e.person}{e.note ? ' · ' : ''}<span data-nt>{e.person}</span>{/if}{#if s}{e.note || e.person ? ' · ' : ''}<span class={s.red ? 'rd' : ''}>{s.text}</span>{/if}</span></div>
          <div class="ea num {kcls(e.kind)}">{sign(e.kind)}{money(e.amount)}<small class="mu" data-nt>{typeById.get(e.typeId ?? '')?.name ?? ''}</small></div>
          <div class="ex">
            <button class="btn ib sm" type="button" aria-label={t('Edit entry')} onclick={() => edit(e)}>{@html ic('edit', 15)}</button>
            <button class="btn ib sm" type="button" aria-label={t('Delete entry')} onclick={() => remove(e)}>{@html ic('del', 15)}</button></div>
        </div>
      {/each}
    {:else}
      <EmptyState text="No entries for these filters" />
    {/each}
  </div>
</section>

<section class="g" style="margin-top:18px">
  {#each [['I will receive', loans.receive, lt.toReceive, 'vi'], ['I have to pay', loans.pay, lt.toPay, 'am']] as const as [title, list, sum, c] (title)}
    <div class="card c4"><div class="ch"><h2 class={c}>{t(title)}</h2><b class="num {c}" style="font-size:22px">{money(sum)}</b></div>
      {#if !list.some((e) => e.status !== 'settled')}<EmptyState text="All clear" />{/if}
      {#each list as e (e.id)}
        {@const s = loanText(e)}
        <div class="li"><span><span data-nt>{e.person}</span> <span class={s?.red ? 'rd' : 'mu'} style="font-size:12px">· {s?.text}</span></span>
          <span style="display:flex;gap:10px;align-items:center"><b class="num">{money(e.amount)}</b>
            {#if e.status !== 'settled'}<button class="btn sm" type="button" onclick={() => settle(e)}>{t('Mark settled')}</button>{/if}</span></div>
      {/each}
    </div>
  {/each}
  <div class="card c4 kpi"><span class="lbl">{t('Net position')}</span>
    <div class="v num cu {lt.net >= 0 ? 'gr' : 'rd'}" style="font-size:34px">{money(lt.net)}</div>
    <div class="n">{t('Money owed to you minus money you owe.')}</div></div>
</section>
