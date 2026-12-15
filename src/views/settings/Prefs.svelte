<!-- M6 S11 Preferences (M6-LLD §5.4–§5.5): profile, theme, currency, compact sidebar, sample data. -->
<script lang="ts">
  import { t, relTime, dLabel } from '../../i18n/translate.ts';
  import * as local from '../../store/local.ts';
  import { entriesInYear, knownYears, putMany, putPrefs, type Meta } from '../../store/local.ts';
  import * as sync from '../../store/sync.ts';
  import { entriesFile } from '../../config.ts';
  import { toast, ic, setTheme, confirmDialog } from '../../ui/ui.ts';
  import SyncChip from '../../ui/SyncChip.svelte';
  import { go, onRender } from '../../main.ts';
  import { CURRENCIES, buildSampleData } from '../../domain/settings.ts';
  import { buildBackup, backupFileName, parseBackup, restoreBackup, deleteMyData } from '../../domain/backup.ts';
  import * as auth from '../../auth/google.ts';
  import { localToday, postDue } from '../../domain/fixed.ts';

  let { meta }: { meta: Meta | null } = $props();

  // Entries change without a new meta reference: follow the app's render tick.
  let v = $state(0);
  $effect(() => onRender(() => v++));
  const liveEntries = $derived.by(() => { void v; void meta; return knownYears().reduce((n, y) => n + entriesInYear(y).length, 0); });

  const p = $derived(meta?.profile);
  const prefs = $derived(meta?.prefs);
  const dark = $derived(document.documentElement.dataset.theme === 'dark');
  const showSample = $derived(!liveEntries && !(meta?.fixed ?? []).some((f) => !f.deleted)); // OP-M6-7
  let busy = $state({ sample: false, backup: false, download: false, restore: false }); // one run per tap, per button (C8)

  // Backup card (§5.4)
  let status = $state(sync.status());
  $effect(() => sync.on('status', (s) => (status = s)));
  const lastBackup = $derived.by(() => { void v; void status; const ts = Object.values(local.getDevice().lastSync); return ts.length ? Math.max(...ts) : null; });
  let fileEl: HTMLInputElement;

  async function guard(kind: keyof typeof busy, fn: () => Promise<void>) {
    if (busy[kind]) return;
    busy[kind] = true;
    try { await fn(); } finally { busy[kind] = false; }
  }
  // sync.now runs inside the tap so ensureToken may open Google's pop-up (user gesture).
  const backUp = () => guard('backup', () => sync.now({ interactive: true }));

  const download = () => guard('download', async () => {
    const r = await sync.ensureYears(knownYears()); // best effort: years only on Drive (OP-M6-12)
    const all = knownYears().flatMap((y) => (local.fileSnapshot(entriesFile(y)) as { entries: local.Entry[] } | null)?.entries ?? []); // tombstones too
    const m = local.getMeta();
    if (!m) return;
    const now = new Date();
    const text = buildBackup(m, all, { sub: local.getDevice().sub, email: m.profile?.email ?? '' }, now);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = backupFileName(now);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast(r.ok ? 'Backup file saved.' : 'Backup file saved. Older years not on this device are missing.');
  });

  const NOT_BACKUP = 'This file is not a PaisaFlow backup';
  function pickFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = ''; // picking the same file again fires change
    if (file) void restore(file);
  }
  const restore = (file: File) => guard('restore', async () => {
    let text: string;
    try {
      if (file.size > 50 * 1024 * 1024) throw new Error('too large'); // DP §8
      text = await file.text();
    } catch {
      return toast(NOT_BACKUP);
    }
    const r = parseBackup(text, local.getDevice().sub);
    if (!r.ok) return toast(r.msg);
    const d = r.data.exportedAt ? new Date(r.data.exportedAt) : null;
    const when = d && !isNaN(+d) ? `${dLabel(localToday(d))} ${d.getFullYear()}` : '—';
    const body = t('Add back anything missing from this backup of {date}? Newer changes are kept.', { date: when })
      + (r.skipped ? ' ' + t('{k} damaged records will be skipped.', { k: r.skipped }) : '');
    if (!(await confirmDialog({ title: 'Restore from file', body, confirmText: 'Confirm' }))) return;
    try {
      const done = await restoreBackup(r.data, local, sync);
      toast(t('Backup restored: {n} entries', { n: done.entries }));
    } catch {
      toast("Couldn't save. Try again.");
    }
  });

  // Delete my data dialog (§5.5, ADR-017). Own native <dialog>: buttons stay disabled while it runs and it offers Try again.
  let delOpen = $state(false), typed = $state(''), running = $state(false), retry = $state(false);
  let box = $state<HTMLDialogElement>();
  const canDelete = $derived(typed.trim() === 'DELETE' && !running); // case-sensitive, never translated
  // Native modal: the rest of the page is inert while it is open.
  $effect(() => { if (delOpen && box && !box.open) { box.showModal(); box.querySelector('input')?.focus(); } });
  let back: HTMLElement | null = null;
  let delSub = '';
  function openDelete() { back = document.activeElement as HTMLElement | null; typed = ''; retry = false; delOpen = true; }
  function closeDelete() { if (running) return; delOpen = false; back?.focus?.(); }
  function deleted() {
    void auth.signOut(); // else the route guard sends a still-signed-in user to #welcome (C3)
    delOpen = false;
    toast('Your data was deleted');
    go('#login');
  }
  function localFailed() { running = false; retry = true; toast("Couldn't save. Try again."); } // D-30; sync stays stopped
  function confirmDelete() {
    if (!canDelete) return;
    running = true;
    // Called synchronously from the tap: ensureToken may need Google's pop-up (user gesture).
    delSub = local.getDevice().sub;
    deleteMyData({ sync, auth, local, sub: delSub }).then((r) => {
      if (r.ok) return deleted();
      if (r.step === 'local') return localFailed();
      running = false;
      delOpen = false;
      toast(r.msg); // DRIVE_FAIL: nothing deleted here, sync restarted
    });
  }
  function tryAgain() { // repeats only the IndexedDB delete, then ADR-017 steps 6–7
    if (running) return;
    running = true;
    local.destroy(delSub).then(() => { local.clearBootSub(); void auth.revoke().catch(() => {}); deleted(); }, localFailed);
  }
  function keydown(e: KeyboardEvent) { // same focus trap and Esc as ConfirmDialog.svelte
    if (e.key === 'Escape') { e.preventDefault(); closeDelete(); return; }
    if (e.key !== 'Tab' || !box) return;
    const f = [...box.querySelectorAll<HTMLElement>('input,button:not(:disabled)')];
    const i = f.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1)?.focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0]?.focus(); }
  }

  const pref = (patch: Parameters<typeof putPrefs>[0]) => putPrefs(patch).catch(() => toast("Couldn't save. Try again."));

  // A year that is on Drive but never downloaded may hold real entries (same rule as Dashboard, OP-M2-13).
  const yearsNotHere = () => knownYears().filter((y) => {
    const { fileIds, lastSync } = local.getDevice(), f = entriesFile(y);
    return fileIds[f] && !lastSync[f];
  });

  const loadSample = () => guard('sample', async () => {
    const want = yearsNotHere();
    if (want.length) await sync.ensureYears(want);
    if (yearsNotHere().length) return toast("Couldn't reach Google Drive to check for your data. Check your connection and try again.");
    if (knownYears().some((y) => entriesInYear(y).length)) return toast('You already have data in your account, so sample data was not added.'); // the download brought real entries
    const s = buildSampleData(localToday(), meta?.categories ?? []);
    try {
      await putMany({ fixed: s.fixed }, s.entries); // adds only: every id is new
    } catch {
      return toast("Couldn't save. Try again.");
    }
    toast('Sample data loaded into your account');
    await postDue(localToday()); // mockup syncFixed(): post the sample fixed costs that are due
  });
</script>

<div class="ph"><div><div class="eb">{t('Settings')}</div><h1 tabindex="-1">{t('Preferences')}</h1></div></div>

<section class="card" style="max-width:640px;display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin-bottom:16px" data-profile>
  {#if p?.picture}<img src={p.picture} alt="" referrerpolicy="no-referrer" style="width:56px;height:56px;border-radius:50%">{/if}
  <div style="flex:1;min-width:200px"><h2 data-nt>{p?.name ?? ''}</h2>
    <div class="mu" style="font-size:13.5px"><span>{t(p?.job ?? '')}</span>{#if p?.phone} · <span data-nt>{p.phoneCc ?? ''} {p.phone}</span>{/if}</div>
    <div class="mu" style="font-size:13px" data-nt>{p?.email ?? ''}</div></div>
  <button class="btn" type="button" onclick={() => go('#settings/details')}>{@html ic('edit', 16)}{t('Edit details')}</button>
</section>

<section class="card" style="max-width:640px;display:flex;flex-direction:column;gap:16px;margin-bottom:16px">
  <h2>{t('Preferences')}</h2>
  <div class="f"><span class="lbl" id="themeLbl">{t('Theme')}</span>
    <div class="seg" role="group" aria-labelledby="themeLbl">
      <button type="button" class:on={!dark} aria-pressed={!dark} onclick={() => setTheme('light')}>{t('Light')}</button>
      <button type="button" class:on={dark} aria-pressed={dark} onclick={() => setTheme('dark')}>{t('Dark')}</button></div></div>
  <div class="fg">
    <label class="f"><span class="lbl">{t('Currency symbol')}</span>
      <select class="in" value={prefs?.currency ?? '₹'} onchange={(e) => pref({ currency: e.currentTarget.value })}>
        {#each CURRENCIES as c (c)}<option value={c} data-nt>{c}</option>{/each}</select></label>
    <label class="li" style="justify-content:flex-start;gap:10px;padding:0;align-self:end;min-height:44px">
      <input type="checkbox" checked={!!prefs?.miniSidebar} onchange={(e) => pref({ miniSidebar: e.currentTarget.checked })} style="width:18px;height:18px">{t('Compact sidebar')}</label>
  </div>
  <div class="li" style="border-top:1px solid var(--line);padding-top:14px;flex-wrap:wrap;gap:10px">
    <span><b>{t('Your account data')}</b></span>
    <span style="display:flex;gap:8px;flex-wrap:wrap">
      {#if showSample}<button class="btn" type="button" disabled={busy.sample} onclick={loadSample}>{t('Load sample data')}</button>{/if}
      <button class="btn" type="button" style="color:var(--red)" onclick={openDelete}>{t('Delete my data')}</button>
    </span>
  </div>
</section>

<section class="card" style="max-width:640px;display:flex;flex-direction:column;gap:14px;margin-bottom:16px" data-backup>
  <div class="ch" style="margin:0"><div><h2>{t('Backup')}</h2><p>{t('Google Drive')} · <span data-nt>{p?.email ?? ''}</span></p></div><SyncChip {status} /></div>
  <div class="li" style="padding:0"><span class="mu">{t('Last backup')}</span><b data-last>{lastBackup == null ? t('Not backed up yet') : relTime(lastBackup)}</b></div>
  <div class="li" style="padding:0"><span class="mu">{t('Entries')}</span><b class="num" data-count>{liveEntries}</b></div>
  <div style="display:flex;gap:8px;flex-wrap:wrap">
    <button class="btn pri" type="button" disabled={busy.backup} onclick={backUp}>{t('Back up now')}</button>
    <button class="btn" type="button" disabled={busy.download} onclick={download}>{@html ic('down', 16)}{t('Download a copy (JSON)')}</button>
    <button class="btn" type="button" disabled={busy.restore} onclick={() => fileEl.click()}>{t('Restore from file')}</button>
    <input type="file" accept=".json,application/json" hidden bind:this={fileEl} aria-label={t('Restore from file')}
      onchange={(e) => pickFile(e.currentTarget)}>
  </div>
</section>

{#if delOpen}
  <dialog class="card del" bind:this={box} aria-labelledby="del-title" onkeydown={keydown}
    oncancel={(e) => { e.preventDefault(); closeDelete(); }}>
    <h2 id="del-title">{t('Delete my data')}</h2>
    <p class="mu">{t('Delete all your PaisaFlow data from this phone and from your Google Drive? This cannot be undone. Sign out on your other devices first.')}</p>
    <label class="f"><span class="lbl">{t('Type {word} to confirm', { word: 'DELETE' })}</span>
      <input class="in" autocomplete="off" bind:value={typed} disabled={running || retry}></label>
    <div class="ch" style="justify-content:flex-end;margin:16px 0 0">
      <button class="btn" type="button" disabled={running} onclick={closeDelete}>{t('Cancel')}</button>
      {#if retry}<button class="btn pri" type="button" disabled={running} onclick={tryAgain}>{t('Try again')}</button>
      {:else}<button class="btn pri" type="button" disabled={!canDelete} onclick={confirmDelete}>{t('Confirm')}</button>{/if}
    </div>
  </dialog>
{/if}

<style>
  /* Same look as the mockup .modal .card (ConfirmDialog), on a native <dialog>. */
  .del { width: min(440px, calc(100% - 32px)); max-width: none; margin: auto; color: inherit; animation: pop .2s ease both; }
  .del::backdrop { background: #0B122666; backdrop-filter: blur(3px); }
</style>
