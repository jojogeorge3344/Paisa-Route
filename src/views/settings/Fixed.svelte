<!-- M6 S8 Fixed monthly (M6-LLD §5.1, FRD §9.1, ADR-012). Rules in domain/settings.ts; posting in M4 postDue. -->
<script lang="ts">
  import { t, money, ymLabel } from '../../i18n/translate.ts';
  import { entriesBetween, putRecord, type Fixed, type Meta } from '../../store/local.ts';
  import { toast, ic, confirmDialog } from '../../ui/ui.ts';
  import Pill from '../../ui/Pill.svelte';
  import EmptyState from '../../ui/EmptyState.svelte';
  import { budgetFor, fixedFor, pctOfSalary } from '../../domain/budget.ts';
  import { localToday, postDue } from '../../domain/fixed.ts';
  import { catLabel, validateFixed, type FixedForm } from '../../domain/settings.ts';

  let { meta }: { meta: Meta | null } = $props();

  const today = localToday(), ym = today.slice(0, 7);
  const blank = (): FixedForm => ({ name: '', catId: 'c-rent', amount: '', day: 1, from: ym, until: '', active: true });
  let form = $state(blank());
  let editId = $state<string | null>(null);
  let busy = $state(false);

  const cats = $derived(meta?.categories ?? []);
  const expCats = $derived(cats.filter((c) => !c.deleted && c.kind === 'expense'));
  const list = $derived((meta?.fixed ?? []).filter((f) => !f.deleted));
  const salary = $derived(budgetFor(meta, entriesBetween(ym + '-01', ym + '-31'), ym).salary);
  const total = $derived(fixedFor(meta, ym).reduce((s, f) => s + f.amount, 0));
  const P = (v: number) => Math.round(pctOfSalary(v, salary));
  const colorOf = (id: string) => cats.find((c) => c.id === id && !c.deleted)?.color ?? 'var(--mute)';

  function edit(f: Fixed) {
    editId = f.id;
    form = { name: f.name, catId: f.catId, amount: f.amount, day: f.day, from: f.from, until: f.until ?? '', active: f.active };
    document.getElementById('fixForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function cancel() { editId = null; form = blank(); }

  async function submit(e: SubmitEvent) {
    e.preventDefault(); // CSP form-action 'none'
    if (busy) return;
    const v = validateFixed(form, cats);
    if (!v.ok) { // typed values kept
      if (v.msg) toast(v.msg);
      else ((e.target as HTMLFormElement).elements.namedItem('until') as HTMLInputElement).focus();
      return;
    }
    const old = list.find((f) => f.id === editId);
    const rec: Fixed = { ...(old ?? { id: 'f-' + crypto.randomUUID(), updatedAt: 0, deviceId: '', deleted: false }), ...v.rec };
    busy = true;
    try {
      await putRecord('fixed', rec);
    } catch {
      busy = false;
      return toast("Couldn't save. Try again.");
    }
    toast(old ? 'Fixed expense saved — future months use the new amount' : 'Fixed expense added');
    cancel();
    const n = await postDue(today); // deterministic ids: never double-posts; ignores paused and deleted definitions
    busy = false;
    if (n > 0) toast(t('Saved · added to the tracker: {n}', { n }));
  }

  async function del(f: Fixed) {
    const ok = await confirmDialog({ title: 'Delete fixed expense', confirmText: 'Delete',
      body: t('Delete “{name}”? Entries already added stay in your history; no new ones will be added.', { name: f.name }) });
    if (!ok) return;
    try {
      await putRecord('fixed', { ...f, deleted: true }); // definition only: posted entries stay (FRD §9.1)
    } catch {
      return toast("Couldn't save. Try again.");
    }
    if (editId === f.id) cancel();
    toast('Fixed expense deleted');
  }
</script>

<div class="ph"><div><div class="eb">{t('Settings')}</div><h1 tabindex="-1">{t('Fixed monthly')}</h1></div></div>
<section class="g" style="align-items:start">
  <div class="card c8"><div class="ch"><div><h2>{t('Fixed monthly expenses')}</h2>
    <p>{t('Rent, loan EMIs, subscriptions — added to the tracker on their day every month, and taken out first in the Budget Planner.')}</p></div></div>
    {#if list.length}
      {#each list as f (f.id)}
        {@const label = catLabel(f.catId, cats)}
        <div class="er" style="grid-template-columns:40px minmax(0,1fr) auto auto" data-id={f.id}>
          <span class="ic" style="--c:{colorOf(f.catId)}" data-nt>{Array.from(label)[0]}</span>
          <div class="em"><b><span data-nt>{f.name}</span> {#if !f.active}<Pill text={t('Paused')} tone="a" />{/if}</b>
            <span><span data-nt>{label}</span> · {t('day')} {f.day} · {ymLabel(f.from)} → {f.until ? ymLabel(f.until) : t('no end')}</span></div>
          <div class="ea num">{money(f.amount)}<small class="mu">{P(f.amount)}% {t('of salary')}</small></div>
          <div class="ex">
            <button class="btn ib sm" type="button" aria-label="{t('Edit')} {f.name}" onclick={() => edit(f)}>{@html ic('edit', 15)}</button>
            <button class="btn ib sm" type="button" aria-label="{t('Delete')} {f.name}" onclick={() => del(f)}>{@html ic('del', 15)}</button>
          </div>
        </div>
      {/each}
      <div class="li" style="border-top:1px solid var(--line);margin-top:8px;padding-top:12px" data-total>
        <b>{t('Total every month')}</b><b class="num">{money(total)} · {P(total)}% {t('of salary')}</b></div>
    {:else}
      <EmptyState text="No fixed expenses yet." />
    {/if}
  </div>

  <form class="card c4" id="fixForm" novalidate style="display:flex;flex-direction:column;gap:12px" onsubmit={submit}>
    <h2>{t(editId ? 'Edit fixed expense' : 'Add fixed expense')}</h2>
    <label class="f"><span class="lbl">{t('Name')}</span><input class="in" name="name" required bind:value={form.name} placeholder={t('e.g. Car loan EMI')}></label>
    <label class="f"><span class="lbl">{t('Category')}</span><select class="in" name="catId" bind:value={form.catId}>
      {#each expCats as c (c.id)}<option value={c.id} data-nt>{c.name}</option>{/each}</select></label>
    <div class="fg">
      <label class="f"><span class="lbl">{t('Amount / month')}</span><input class="in num" name="amount" type="number" min="1" required bind:value={form.amount}></label>
      <label class="f"><span class="lbl">{t('Day of month')}</span><input class="in" name="day" type="number" min="1" max="31" bind:value={form.day}></label>
    </div>
    <div class="fg">
      <label class="f"><span class="lbl">{t('Starts')}</span><input class="in" name="from" type="month" required bind:value={form.from}></label>
      <label class="f"><span class="lbl">{t('Ends (optional)')}</span><input class="in" name="until" type="month" bind:value={form.until}></label>
    </div>
    <label class="li" style="justify-content:flex-start;gap:10px;padding:0"><input type="checkbox" name="active" bind:checked={form.active} style="width:18px;height:18px">{t('Active (untick to pause)')}</label>
    <div style="display:flex;gap:10px">
      <button class="btn pri" type="submit" style="flex:1" disabled={busy}>{t(editId ? 'Save' : 'Add fixed expense')}</button>
      {#if editId}<button type="button" class="btn" onclick={cancel}>{t('Cancel')}</button>{/if}
    </div>
    <div class="mu" style="font-size:12px">{t('Past months from the start date are filled in automatically. Deleting one auto entry in the tracker skips just that month.')}</div>
  </form>
</section>
