<!-- M6 S9 Categories (M6-LLD §5.2, FRD §9.2, ADR-015). Rules in domain/settings.ts. -->
<script lang="ts">
  import { t } from '../../i18n/translate.ts';
  import { entriesInYear, knownYears, putMany, putRecord, type Category, type Meta } from '../../store/local.ts';
  import { ensureYears } from '../../store/sync.ts';
  import { toast, ic, confirmDialog } from '../../ui/ui.ts';
  import Pill from '../../ui/Pill.svelte';
  import { cascadeCategory, splitTotal, validateCategory, type CategoryForm } from '../../domain/settings.ts';

  let { meta }: { meta: Meta | null } = $props();

  const blank = (): CategoryForm => ({ name: '', typeId: 't-exp', grp: 'need', pct: 0, color: '#1240E0' });
  let form = $state(blank());
  let editId = $state<string | null>(null);
  let filter = $state('');
  let busy = $state(false);
  let nameEl: HTMLInputElement;

  const cats = $derived(meta?.categories ?? []);
  const types = $derived(meta?.types ?? []);
  const liveCats = $derived(cats.filter((c) => !c.deleted));
  const liveTypes = $derived(types.filter((x) => !x.deleted));
  const total = $derived(splitTotal(cats));
  const flex = (kind?: string) => kind === 'expense' || kind === 'saving';
  const formFlex = $derived(flex(liveTypes.find((x) => x.id === form.typeId)?.kind));
  const shown = $derived(liveCats.filter((c) => !filter || c.typeId === filter));
  const allEntries = () => knownYears().flatMap((y) => entriesInYear(y));
  const GRP: Record<string, string> = { need: 'Need', want: 'Want', save: 'Save' };

  function onType() { // "None" exists only for non expense/saving types (OP-M6-5)
    if (!formFlex) form.grp = '';
    else if (!form.grp) form.grp = 'need';
  }
  function edit(c: Category) {
    editId = c.id;
    form = { name: c.name, typeId: c.typeId, grp: c.grp ?? '', pct: c.pct ?? 0, color: c.color ?? '#1240E0' };
    document.getElementById('catForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function cancel() { editId = null; form = blank(); }

  async function submit(e: SubmitEvent) {
    e.preventDefault(); // CSP form-action 'none'
    if (busy) return;
    const v = validateCategory(form, cats, types, editId ?? undefined);
    if (!v.ok) { if (v.msg) toast(v.msg); else nameEl.focus(); return; }
    const old = cats.find((c) => c.id === editId);
    busy = true;
    try {
      if (old) {
        await ensureYears(knownYears()); // best effort: years only on Drive get the cascade too (OP-M6-6)
        const rec = { ...old, ...v.rec };
        await putMany({ categories: [rec] }, cascadeCategory(rec, allEntries())); // one transaction: no partial cascade
      } else {
        await putRecord('categories', { id: 'c-' + crypto.randomUUID(), ...v.rec, updatedAt: 0, deviceId: '', deleted: false });
      }
    } catch {
      return toast("Couldn't save. Try again.");
    } finally {
      busy = false;
    }
    toast(old ? 'Category saved' : 'Category added');
    cancel();
  }

  async function del(c: Category) {
    const used = allEntries().some((e) => e.catId === c.id) || (meta?.fixed ?? []).some((f) => !f.deleted && f.catId === c.id);
    const ok = await confirmDialog({ title: 'Delete category', confirmText: 'Delete',
      body: t('Delete category “{name}”?', { name: c.name }) + (used ? ' ' + t('Entries using it will show as “Uncategorised”.') : '') });
    if (!ok) return;
    try {
      await putRecord('categories', { ...c, deleted: true });
    } catch {
      return toast("Couldn't save. Try again.");
    }
    if (editId === c.id) cancel();
    toast('Category deleted');
  }
</script>

<div class="ph"><div><div class="eb">{t('Settings')}</div><h1 tabindex="-1">{t('Categories')}</h1></div></div>
<section class="g" style="align-items:start">
  <div class="card c8"><div class="ch"><div><h2>{t('Categories')}</h2><p>{t('Split % = default share of flexible money (salary minus fixed costs).')}</p></div>
    <Pill text="{t('Split total')} {total}%" tone={total === 100 ? 'g' : 'r'} /></div>
    <div class="chips wrap" style="margin-bottom:8px">
      <button class="chip" class:on={!filter} type="button" aria-pressed={!filter} onclick={() => (filter = '')}>{t('All types')}</button>
      {#each liveTypes as x (x.id)}
        <button class="chip" class:on={filter === x.id} type="button" aria-pressed={filter === x.id} onclick={() => (filter = x.id)}><span data-nt>{x.name}</span> · {liveCats.filter((c) => c.typeId === x.id).length}</button>
      {/each}
    </div>
    <div class="scroll"><table class="stack"><thead><tr><th>{t('Name')}</th><th>{t('Type')}</th><th>{t('Group')}</th><th class="r">{t('Split %')}</th><th class="r">{t('Actions')}</th></tr></thead><tbody>
      {#each shown as c (c.id)}
        <tr data-id={c.id}><td><span style="display:inline-flex;gap:10px;align-items:center"><i class="dot" style="background:{c.color}"></i><span data-nt>{c.name}</span></span></td>
          <td data-nt>{types.find((x) => x.id === c.typeId && !x.deleted)?.name ?? '—'}</td>
          <td>{c.grp ? t(GRP[c.grp] ?? c.grp) : '—'}</td>
          <td class="r">{flex(c.kind) ? `${c.pct ?? 0}%` : '—'}</td>
          <td class="r" style="white-space:nowrap">
            <button class="btn ib sm" type="button" aria-label="{t('Edit')} {c.name}" onclick={() => edit(c)}>{@html ic('edit', 15)}</button>
            <button class="btn ib sm" type="button" aria-label="{t('Delete')} {c.name}" onclick={() => del(c)}>{@html ic('del', 15)}</button></td></tr>
      {/each}
    </tbody></table></div>
  </div>

  <form class="card c4" id="catForm" novalidate style="display:flex;flex-direction:column;gap:12px" onsubmit={submit}>
    <h2>{t(editId ? 'Edit category' : 'Add category')}</h2>
    <label class="f"><span class="lbl">{t('Name')}</span><input class="in" name="name" required bind:this={nameEl} bind:value={form.name} placeholder={t('e.g. Gym membership')}></label>
    <div class="fg">
      <label class="f"><span class="lbl">{t('Type')}</span><select class="in" name="typeId" bind:value={form.typeId} onchange={onType}>
        {#each liveTypes as x (x.id)}<option value={x.id} data-nt>{x.name}</option>{/each}</select></label>
      <label class="f"><span class="lbl">{t('Group')}</span><select class="in" name="grp" bind:value={form.grp}>
        <option value="need">{t('Need')}</option><option value="want">{t('Want')}</option><option value="save">{t('Save')}</option>
        {#if !formFlex}<option value="">{t('None')}</option>{/if}</select></label>
    </div>
    <div class="fg">
      {#if formFlex}<label class="f"><span class="lbl">{t('Split %')}</span><input class="in" name="pct" type="number" min="0" max="100" step="1" bind:value={form.pct}></label>{/if}
      <label class="f"><span class="lbl">{t('Colour')}</span><input class="in" name="color" type="color" bind:value={form.color} style="padding:4px"></label>
    </div>
    <div style="display:flex;gap:10px">
      <button class="btn pri" type="submit" style="flex:1" disabled={busy}>{t(editId ? 'Save category' : 'Add category')}</button>
      {#if editId}<button type="button" class="btn" onclick={cancel}>{t('Cancel')}</button>{/if}
    </div>
  </form>
</section>
