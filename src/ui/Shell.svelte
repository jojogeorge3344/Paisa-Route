<!-- App shell (M7-LLD §3.4–§3.5, mockup markup): sidebar ≥ 900 px (mini mode), drawer below, sync chip, user block. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../i18n/translate.ts';
  import { ic, setTheme } from './ui.ts';
  import SyncChip from './SyncChip.svelte';
  import * as sync from '../store/sync.ts';
  import { putPrefs, type Meta } from '../store/local.ts';
  import { go } from '../main.ts';
  import { signOut } from '../auth/google.ts';

  let { route, meta, children }: { route: string; meta: Meta | null; children: Snippet } = $props();

  const NAV = [['#dashboard', 'Dashboard', 'dash'], ['#budget', 'Budget Planner', 'budget'], ['#tracker', 'Financial Tracker', 'track'], ['#reports', 'Reports', 'rep']];
  const SETNAV = [['#settings/fixed', 'Fixed monthly', 'repeat'], ['#settings/categories', 'Categories', 'cal'], ['#settings/types', 'Types', 'track'],
    ['#settings/prefs', 'Preferences', 'set'], ['#settings/lang', 'Language', 'info']];

  let status = $state(sync.status());
  $effect(() => sync.on('status', (s) => (status = s)));
  let open = $state(false);
  let setOpen = $state(false);
  let menuBtn: HTMLButtonElement;
  let side: HTMLElement;

  const mini = $derived(!!meta?.prefs?.miniSidebar);
  const inSettings = $derived(route.startsWith('#settings'));
  const groupOpen = $derived((setOpen || inSettings) && !mini);
  const dark = $derived(document.documentElement.dataset.theme === 'dark');
  const p = $derived(meta?.profile);
  const initials = $derived((p?.name ?? '').split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase());

  function nav(r: string) { close(); go(r); }
  function openDrawer() { open = true; queueMicrotask(() => (side.querySelector('.nav.on, .nav') as HTMLElement | null)?.focus()); }
  function close() { if (!open) return; open = false; menuBtn?.focus(); }
  function settings() {
    if (mini) { void putPrefs({ miniSidebar: false }).catch(() => {}); setOpen = true; } // mockup: opening Settings leaves mini mode
    else setOpen = !groupOpen;
  }
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && open) close(); }} />

<div class="app">
  <div class="scrim" class:on={open} role="presentation" onclick={close}></div>
  <div class="rail">
    <aside class="side" class:mini class:open bind:this={side} aria-label={t('Main menu')}>
      <div class="brand"><div class="logo" aria-hidden="true">₹</div>
        <div class="bt" style="flex:1"><div style="font-family:'Space Grotesk';font-weight:700;font-size:18px" data-nt>PaisaFlow</div>
          <div style="font-size:12px;color:var(--mute)">{t('Money, made clear')}</div></div>
        <button class="tog mtog" type="button" aria-label={t(mini ? 'Expand menu' : 'Collapse menu')} title={t(mini ? 'Expand menu' : 'Collapse menu')}
          onclick={() => void putPrefs({ miniSidebar: !mini }).catch(() => {})}>{@html ic(mini ? 'right' : 'left')}</button></div>
      <div class="ml">{t('MENU')}</div>
      {#each NAV as [r, label, icon]}
        <button class="nav" class:on={route.startsWith(r)} type="button" title={t(label)} aria-label={t(label)}
          aria-current={route.startsWith(r) ? 'page' : undefined} onclick={() => nav(r)}>{@html ic(icon)}<span class="t">{t(label)}</span></button>
      {/each}
      <button class="nav" class:par={inSettings} type="button" aria-expanded={groupOpen} title={t('Settings')} aria-label={t('Settings')} onclick={settings}>
        {@html ic('set')}<span class="t" style="flex:1">{t('Settings')}</span><span class="t chev" class:open={groupOpen}>{@html ic('right', 16)}</span></button>
      {#if groupOpen}
        <div class="sub">
          {#each SETNAV as [r, label, icon]}
            <button class="nav" class:on={route.startsWith(r)} type="button" title={t(label)} aria-current={route.startsWith(r) ? 'page' : undefined}
              onclick={() => nav(r)}>{@html ic(icon, 16)}<span class="t">{t(label)}</span></button>
          {/each}
        </div>
      {/if}
      <div class="foot">
        <SyncChip {status} />
        <button class="nav" type="button" title={t(dark ? 'Light mode' : 'Dark mode')} onclick={() => setTheme(dark ? 'light' : 'dark')}>
          {@html ic(dark ? 'sun' : 'moon')}<span class="t">{t(dark ? 'Light mode' : 'Dark mode')}</span></button>
        <div class="user"><div class="av" aria-hidden="true" data-nt>{initials}</div>
          <div class="uinfo" style="flex:1"><div style="font-size:14px;font-weight:600" data-nt>{p?.name ?? ''}</div>
            <div style="font-size:12px;color:var(--mute)" data-nt>{p?.email ?? ''}</div></div>
          <button class="btn sm ubtn" type="button" onclick={() => void signOut()}>{t('Sign out')}</button></div>
      </div>
    </aside>
  </div>
  <main id="main">
    <div class="topbar">
      <button class="tog" type="button" bind:this={menuBtn} aria-label={t('Menu')} aria-expanded={open} style="width:44px;height:44px" onclick={openDrawer}>{@html ic('menu')}</button>
      <b style="font-family:'Space Grotesk';font-size:17px;flex:1" data-nt>PaisaFlow</b>
      <SyncChip {status} />
    </div>
    {@render children()}
  </main>
</div>
