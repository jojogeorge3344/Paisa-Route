<!-- M3 S5 Budget Planner (M3-LLD §4, ADR-010, mockup VIEWS.budget). All maths in domain/budget.ts. -->
<script module lang="ts">
  let readyDismissed = false; // D-18: per session (until reload), survives route changes
</script>

<script lang="ts">
  import { t, money, ymLabel } from '../i18n/translate.ts';
  import { entriesBetween, putRecord, type Meta } from '../store/local.ts';
  import { toast } from '../ui/ui.ts';
  import { go, onRender } from '../main.ts';
  import Pill from '../ui/Pill.svelte';
  import EmptyState from '../ui/EmptyState.svelte';
  import { budgetFor, budgetId, calcBudget, clampPct, createInitialBudget, fixedStatus, isYm, pctOfSalary, perDay, spentByCat, toSalary } from '../domain/budget.ts';

  let { route, meta }: { route: string; meta: Meta | null } = $props();

  let dismissed = $state(readyDismissed);
  const showReady = $derived(!dismissed && new URLSearchParams(route.split('?')[1] ?? '').get('ready') === '1');
  function dismiss() { readyDismissed = dismissed = true; }

  const now = new Date();
  const thisYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthEntries = (ym: string) => entriesBetween(ym + '-01', ym + '-31');

  // getMeta() keeps its reference when only entries change, so follow the app's render tick for entries.
  let v = $state(0);
  $effect(() => onRender(() => v++));

  function draftFor(ym: string) {
    const b = budgetFor(meta, monthEntries(ym), ym);
    // weightsFor drops 0s; keep a saved 0% row so it can be raised again without Reset (TC-M3-015 only hides unsaved defaults).
    const saved = meta?.budgets?.find((r) => r.id === budgetId(ym) && !r.deleted)?.w ?? {};
    const zeros = Object.fromEntries(Object.keys(saved).filter((id) => saved[id] === 0).map((id) => [id, 0]));
    return { ym, salaryText: String(b.salary), w: { ...zeros, ...b.w } };
  }
  // The draft is rebuilt only on month change and after Save/Reset, never from a sync re-render.
  const first = draftFor(thisYm);
  let draft = $state(first);
  let salaryNum = $state(toSalary(first.salaryText));

  // Salary recomputes 450 ms after the last key (FRD §6.2); the field itself is never rewritten while typing, so the cursor stays.
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(timer));
  function onSalaryInput() {
    clearTimeout(timer);
    timer = setTimeout(() => (salaryNum = toSalary(draft.salaryText)), 450);
  }
  function onSalaryBlur() {
    clearTimeout(timer);
    salaryNum = toSalary(draft.salaryText);
    draft.salaryText = String(salaryNum);
  }
  function setDraft(ym: string) {
    clearTimeout(timer);
    draft = draftFor(ym);
    salaryNum = toSalary(draft.salaryText);
  }
  // Only Save and Reset write (ADR-010 §5); M7 stamp() overwrites updatedAt/deviceId. On failure the draft stays (LLD §5, D-30).
  async function write(rec: { id: string; ym: string; salary: number; w: Record<string, number> }, done: string) {
    try {
      await putRecord('budgets', { ...rec, updatedAt: 0, deviceId: '', deleted: false });
    } catch {
      return toast("Couldn't save. Try again.");
    }
    toast(done);
    setDraft(rec.ym);
  }
  const save = () => write({ id: budgetId(draft.ym), ym: draft.ym, salary: toSalary(draft.salaryText), w: { ...draft.w } },
    `${t('Budget plan saved for')} ${ymLabel(draft.ym)}`);
  const reset = () => write(createInitialBudget(draft.ym, 0, cats), 'Budget reset to ₹0 — enter your salary');
  function onPct(id: string, el: HTMLInputElement) { draft.w[id] = clampPct(+el.value); }

  const entries = $derived.by(() => { void v; return monthEntries(draft.ym); });
  const base = $derived(budgetFor(meta, entries, draft.ym));
  const cats = $derived((meta?.categories ?? []).filter((c) => !c.deleted));
  const catById = $derived(new Map(cats.map((c) => [c.id, c])));
  const plan = $derived(calcBudget(salaryNum, base.fixed, draft.w, cats));
  const spent = $derived(spentByCat(entries, draft.ym));
  const spentTotal = $derived(Object.values(spent).reduce((a, b) => a + b, 0));
  const P = (x: number) => Math.round(pctOfSalary(x, plan.salary));
  const seg = $derived([['Fixed', plan.fixedTotal, '#1240E0'], ['Needs', plan.needs, '#4C6EF5'], ['Wants', plan.wants, '#F08C00'],
    ['Savings', plan.saveTotal, '#2F9E44']] as const);
  const rows = $derived(Object.keys(draft.w).filter((id) => catById.has(id))); // LLD §5: skip weights of deleted categories
</script>

{#if showReady}
  <div class="card" style="margin-bottom:16px;display:flex;gap:14px;align-items:flex-start;border-color:var(--pri);background:var(--pris)">
    <div style="flex:1;min-width:0"><b style="font-size:16px">{t('Your budget plan is ready')}</b>
      <p class="mu" style="margin:4px 0 10px;font-size:13.5px"><b class="num" style="color:var(--ink)">{money(plan.salary)}</b> ·
        <span>{t('Fixed costs come off first, then needs, wants and savings. Change the amount or the % below any time.')}</span></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn pri sm" type="button" onclick={() => { dismiss(); go('#settings/fixed'); }}>{t('Add rent / EMI')}</button>
        <button class="btn sm" type="button" onclick={dismiss}>{t('Got it')}</button></div></div>
  </div>
{/if}

<div class="ph"><div><div class="eb">{t('Fixed costs come off first, the rest is split for you')}</div><h1 tabindex="-1">{t('Budget Planner')}</h1></div>
  <label class="f"><span class="lbl">{t('Month')}</span><input class="in" type="month" value={draft.ym}
    onchange={(e) => { const el = e.currentTarget; if (isYm(el.value)) setDraft(el.value); else if (el.value) el.value = draft.ym; }}></label></div>

<section class="g">
  <div class="hero c6" style="grid-template-columns:1fr"><div><label class="lbl" for="salary">{t('Monthly salary / income')}</label>
    <div style="display:flex;align-items:center;gap:6px;margin:8px 0 14px;background:#ffffff1c;border:1px solid #ffffff33;border-radius:16px;padding:4px 16px">
      <span class="num" style="font-size:32px" data-nt>{meta?.prefs?.currency ?? '₹'}</span>
      <input id="salary" type="text" inputmode="numeric" autocomplete="off" bind:value={draft.salaryText}
        oninput={onSalaryInput} onblur={onSalaryBlur}
        style="flex:1;width:100%;background:none;border:0;outline:none;color:#fff;font:600 36px 'Space Grotesk',sans-serif;padding:6px 0"></div>
    <div class="hstats">
      <div>{t('Fixed costs')}<b class="num">{money(plan.fixedTotal)} · {P(plan.fixedTotal)}%</b></div>
      <div>{t('Flexible money')}<b class="num">{money(plan.flexible)}</b></div>
      <div>{t('Must save')}<b class="num">{money(plan.saveTotal)}</b></div></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">
      <button class="btn" type="button" style="background:#fff;color:#1240E0;border-color:#fff" onclick={save}>{t('Save plan')}</button>
      <button class="btn" type="button" style="background:transparent;color:#fff;border-color:#ffffff66" onclick={reset}>{t('Reset to ₹0')}</button>
      {#if base.saved}<span class="pill" style="background:#ffffff26;color:#fff;align-self:center">{t('Saved plan')}</span>{/if}</div>
  </div></div>

  <div class="card c6" style="display:flex;flex-direction:column;gap:14px"><div class="ch" style="margin:0"><div><h2>{t('Where your salary goes')}</h2>
    <p>{ymLabel(draft.ym)} · {money(plan.salary)}</p></div></div>
    <div class="split">{#each seg as [, val, color]}<i style="width:{P(val)}%;background:{color}"></i>{/each}</div>
    <div class="leg">{#each seg as [label, val, color]}<span><i class="dot" style="background:{color}"></i>{t(label)} <b class="num">{money(val)}</b> <span class="mu">{P(val)}%</span></span>{/each}</div>
    <div class="g" style="gap:12px">
      <div class="c6" style="background:var(--card2);border:1px solid var(--line);border-radius:14px;padding:12px"><div class="lbl">{t('Max you can spend')}</div>
        <div class="num" style="font-size:22px">{money(plan.spendLimit)}</div>
        <div class="mu" style="font-size:12px">{t('about')} {money(perDay(plan.spendLimit, draft.ym))} {t('a day')}</div></div>
      <div class="c6" style="background:var(--card2);border:1px solid var(--line);border-radius:14px;padding:12px"><div class="lbl">{t('Spent so far')}</div>
        <div class="num" style="font-size:22px">{money(spentTotal)}</div>
        <div class="mu" style="font-size:12px">{plan.spendLimit ? Math.round((spentTotal / plan.spendLimit) * 100) : 0}% {t('of limit')}</div></div>
    </div>
    <div class={plan.wsum === 100 ? 'gr' : 'rd'} style="font-size:13px;font-weight:600" aria-live="polite">{plan.wsum === 100
      ? t('Flexible split adds up to 100%') : `${t('Flexible split adds up to')} ${plan.wsum}% — ${t('make it 100%')}`}</div>
  </div>
</section>

<section class="card"><div class="ch"><div><h2>{t('Fixed every month')}</h2><p>{t('Taken out first. Added to the tracker automatically on their day.')}</p></div>
  <button class="btn sm" type="button" onclick={() => go('#settings/fixed')}>{t('Manage fixed expenses')}</button></div>
  {#if plan.fixed.length}
    <div class="alloc">
      {#each plan.fixed as fx (fx.id)}
        {@const paid = fixedStatus(fx, entries, draft.ym, '') === 'paid'}
        <div class="al"><div class="li" style="padding:0"><span><b data-nt>{fx.name}</b><br>
          <span class="mu" style="font-size:12px"><span data-nt>{catById.get(fx.catId)?.name ?? ''}</span> · {t('day')} {fx.day}</span></span>
          <Pill text={t(paid ? 'Paid' : 'Upcoming')} tone={paid ? 'g' : 'a'} /></div>
          <div class="li" style="padding:0"><b class="num" style="font-size:22px">{money(fx.amount)}</b>
            <span class="mu" style="font-size:12.5px">{P(fx.amount)}% {t('of salary')}{fx.until ? ` · ${t('till')} ${ymLabel(fx.until)}` : ''}</span></div></div>
      {/each}
    </div>
  {:else}
    <EmptyState text="No fixed expenses yet. Add rent, EMIs or subscriptions in Settings." />
  {/if}
</section>

<section class="card"><div class="ch"><div><h2>{t('Flexible money split')} · {money(plan.flexible)}</h2>
  <p>{t('Each % is a share of what is left after fixed costs. Change any row for this month.')}</p></div></div>
  <div class="alloc">
    {#each rows as id (id)}
      {@const c = catById.get(id)!}
      {@const limit = plan.limits[id] ?? 0}
      {@const sp = spent[id] ?? 0}
      {@const p = limit ? Math.round((sp / limit) * 100) : 0}
      {@const over = sp > limit}
      <div class="al"><div class="li" style="padding:0"><b data-nt>{c.name}</b>
        <span style="display:flex;align-items:center;gap:6px"><input class="in num" type="number" min="0" max="100" step="1" value={draft.w[id]}
          oninput={(e) => onPct(id, e.currentTarget)} onblur={(e) => (e.currentTarget.value = String(draft.w[id]))}
          aria-label="{c.name} {t('percent')}">%</span></div>
        <div class="li" style="padding:0"><b class="num" style="font-size:22px">{money(limit)}</b>
          <span class="mu" style="font-size:12.5px">{P(limit)}% {t('of salary')} · {money(perDay(limit, draft.ym))}{t('/day')}</span></div>
        {#if c.kind === 'saving'}
          <div class="mu" style="font-size:12.5px">{t('Move this on salary day — pay yourself first.')}</div>
        {:else}
          <div class="bar"><i style="width:{Math.min(p, 100)}%;background:{over ? 'var(--red)' : c.color}"></i></div>
          <div style="font-size:12.5px" class={over ? 'rd' : 'mu'}>{over
            ? `${money(sp - limit)} ${t('over')} · ${t('spent')} ${money(sp)}`
            : `${money(sp)} ${t('spent')} · ${money(limit - sp)} ${t('left')}`}</div>
        {/if}
      </div>
    {/each}
  </div>
</section>
