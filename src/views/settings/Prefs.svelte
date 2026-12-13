<!-- M6 S11 Preferences (M6-LLD §5.4–§5.5): profile, theme, currency, compact sidebar, sample data. -->
<script lang="ts">
  import { t } from '../../i18n/translate.ts';
  import { entriesInYear, knownYears, putMany, putPrefs, type Meta } from '../../store/local.ts';
  import { toast, ic, setTheme } from '../../ui/ui.ts';
  import { go, onRender } from '../../main.ts';
  import { CURRENCIES, buildSampleData } from '../../domain/settings.ts';
  import { localToday } from '../../domain/fixed.ts';

  let { meta }: { meta: Meta | null } = $props();

  // Entries change without a new meta reference: follow the app's render tick.
  let v = $state(0);
  $effect(() => onRender(() => v++));
  const liveEntries = $derived.by(() => { void v; void meta; return knownYears().reduce((n, y) => n + entriesInYear(y).length, 0); });

  const p = $derived(meta?.profile);
  const prefs = $derived(meta?.prefs);
  const dark = $derived(document.documentElement.dataset.theme === 'dark');
  const showSample = $derived(!liveEntries && !(meta?.fixed ?? []).some((f) => !f.deleted)); // OP-M6-7
  let busy = $state<'' | 'sample'>('');

  const pref = (patch: Parameters<typeof putPrefs>[0]) => putPrefs(patch).catch(() => toast("Couldn't save. Try again."));

  async function loadSample() {
    if (busy) return;
    busy = 'sample';
    const s = buildSampleData(localToday(), meta?.categories ?? []);
    try {
      await putMany({ fixed: s.fixed }, s.entries); // adds only: every id is new
      toast('Sample data loaded into your account');
    } catch {
      toast("Couldn't save. Try again.");
    } finally {
      busy = '';
    }
  }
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
      {#if showSample}<button class="btn" type="button" disabled={busy === 'sample'} onclick={loadSample}>{t('Load sample data')}</button>{/if}
    </span>
  </div>
</section>
