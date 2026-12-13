<!-- M6 S10 Types (M6-LLD §5.3, FRD §9.3, ADR-015). Rules in domain/settings.ts. -->
<script lang="ts">
  import { t } from '../../i18n/translate.ts';
  import { entriesInYear, knownYears, putMany, putRecord, type Meta, type TypeRec } from '../../store/local.ts';
  import { ensureYears } from '../../store/sync.ts';
  import { toast, ic, confirmDialog } from '../../ui/ui.ts';
  import Pill from '../../ui/Pill.svelte';
  import { BEHAV, canDeleteType, cascadeType, validateType, type TypeForm } from '../../domain/settings.ts';
  import type { Kind } from '../../domain/entries.ts';
  import { onRender } from '../../main.ts';

  let { meta }: { meta: Meta | null } = $props();

  const blank = (): TypeForm => ({ name: '', kind: 'expense', color: '#1240E0' });
  let form = $state(blank());
  let editId = $state<string | null>(null);
  let busy = $state(false);
  let nameEl: HTMLInputElement;

  const types = $derived(meta?.types ?? []);
  const cats = $derived(meta?.categories ?? []);
  const liveTypes = $derived(types.filter((x) => !x.deleted));
  const allEntries = () => knownYears().flatMap((y) => entriesInYear(y));
  let v = $state(0); // entries change without a new meta reference: follow the app's render tick
  $effect(() => onRender(() => v++));
  const entryCount = $derived.by(() => { void v; const n: Record<string, number> = {}; for (const e of allEntries()) if (e.typeId) n[e.typeId] = (n[e.typeId] ?? 0) + 1; return n; });

  function edit(x: TypeRec) {
    editId = x.id;
    form = { name: x.name, kind: x.kind, color: x.color ?? '#1240E0' };
    document.getElementById('typeForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function cancel() { editId = null; form = blank(); }

  async function submit(e: SubmitEvent) {
    e.preventDefault(); // CSP form-action 'none'
    if (busy) return;
    const v = validateType(form, types, editId ?? undefined);
    if (!v.ok) { if (v.msg) toast(v.msg); else nameEl.focus(); return; }
    const old = types.find((x) => x.id === editId);
    busy = true;
    try {
      if (old) {
        await ensureYears(knownYears()); // best effort: years only on Drive get the cascade too (OP-M6-6)
        const rec = { ...old, ...v.rec };
        const c = cascadeType(rec, cats, allEntries());
        await putMany({ types: [rec], categories: c.cats }, c.entries); // one transaction: no partial cascade
      } else {
        await putRecord('types', { id: 't-' + crypto.randomUUID(), ...v.rec, updatedAt: 0, deviceId: '', deleted: false });
      }
    } catch {
      return toast("Couldn't save. Try again.");
    } finally {
      busy = false;
    }
    toast(old ? 'Type saved' : 'Type added — pick it when you add a category');
    cancel();
  }

  async function del(x: TypeRec) {
    const can = canDeleteType(x.id, types, cats);
    if (!can.ok) return toast(t(can.msg, can.vars));
    if (!(await confirmDialog({ title: 'Delete type', confirmText: 'Delete', body: t('Delete type “{name}”?', { name: x.name }) }))) return;
    try {
      await putRecord('types', { ...x, deleted: true });
    } catch {
      return toast("Couldn't save. Try again.");
    }
    if (editId === x.id) cancel();
    toast('Type deleted');
  }
</script>

<div class="ph"><div><div class="eb">{t('Settings')}</div><h1 tabindex="-1">{t('Types')}</h1></div></div>
<section class="g" style="align-items:start">
  <div class="card c8"><div class="ch"><div><h2>{t('Types')}</h2>
    <p>{t('Every category and entry has a type. These appear in the Type dropdowns. "Works as" tells the app how to count the money.')}</p></div>
    <Pill text="{liveTypes.length} {t('types')}" tone="b" /></div>
    <div class="scroll"><table class="stack"><thead><tr><th>{t('Type')}</th><th>{t('Works as')}</th><th class="r">{t('Categories')}</th><th class="r">{t('Entries')}</th><th class="r">{t('Actions')}</th></tr></thead><tbody>
      {#each liveTypes as x (x.id)}
        <tr data-id={x.id}><td><span style="display:inline-flex;gap:10px;align-items:center"><i class="dot" style="background:{x.color}"></i><b style="font-weight:600" data-nt>{x.name}</b></span></td>
          <td class="mu">{t(BEHAV[x.kind as Kind] ?? x.kind)}</td>
          <td class="r">{cats.filter((c) => !c.deleted && c.typeId === x.id).length}</td>
          <td class="r">{entryCount[x.id] ?? 0}</td>
          <td class="r" style="white-space:nowrap">
            <button class="btn ib sm" type="button" aria-label="{t('Edit')} {x.name}" onclick={() => edit(x)}>{@html ic('edit', 15)}</button>
            <button class="btn ib sm" type="button" aria-label="{t('Delete')} {x.name}" onclick={() => del(x)}>{@html ic('del', 15)}</button></td></tr>
      {/each}
    </tbody></table></div>
  </div>

  <form class="card c4" id="typeForm" novalidate style="display:flex;flex-direction:column;gap:12px" onsubmit={submit}>
    <h2>{t(editId ? 'Edit type' : 'Add type')}</h2>
    <label class="f"><span class="lbl">{t('Type name')}</span><input class="in" name="name" required bind:this={nameEl} bind:value={form.name} placeholder={t('e.g. Refund, Gift received, Investment')}></label>
    <label class="f"><span class="lbl">{t('Works as')}</span><select class="in" name="kind" bind:value={form.kind}>
      {#each Object.entries(BEHAV) as [k, label] (k)}<option value={k}>{t(label)}</option>{/each}</select></label>
    <label class="f"><span class="lbl">{t('Colour')}</span><input class="in" name="color" type="color" bind:value={form.color} style="padding:4px"></label>
    <div style="display:flex;gap:10px">
      <button class="btn pri" type="submit" style="flex:1" disabled={busy}>{t(editId ? 'Save type' : 'Add type')}</button>
      {#if editId}<button type="button" class="btn" onclick={cancel}>{t('Cancel')}</button>{/if}
    </div>
    <div class="mu" style="font-size:12px">{t("A type that still has categories can't be deleted. Move those categories to another type first.")}</div>
  </form>
</section>
