<!-- M6 S12 Language (M6-LLD §5.6, ADR-019). setLang saves prefs + boot, sets <html lang>, re-renders and toasts. -->
<script lang="ts">
  import { t, getLang, setLang, LANGS } from '../../i18n/translate.ts';
  import Pill from '../../ui/Pill.svelte';
  const cur = getLang();
</script>

<div class="ph"><div><div class="eb">{t('Settings')}</div><h1 tabindex="-1">{t('Language')}</h1></div></div>
<section class="card" style="display:flex;flex-direction:column;gap:16px">
  <div class="ch" style="margin:0"><div><h2>{t('Language preference')}</h2><p>{t('The whole app switches to the language you pick.')}</p></div></div>
  <div class="lang">
    {#each LANGS as [code, nat, eng] (code)}
      <button class="lc" class:on={cur === code} type="button" aria-pressed={cur === code} onclick={() => setLang(code)}>
        <span class="lg" data-nt>{Array.from(nat).slice(0, code === 'en' || code === 'de' ? 2 : 1).join('')}</span>
        <span style="flex:1"><b style="display:block;font-size:16px" data-nt>{nat}</b><span class="mu" style="font-size:13px" data-nt>{eng}</span></span>
        {#if cur === code}<Pill text={t('Active')} tone="b" />{/if}
      </button>
    {/each}
  </div>
  <div class="mu" style="font-size:12.5px">{t("PDF reports use English (German when German is picked), because PDF fonts can't show Indian scripts. Excel files follow the language you pick.")}</div>
</section>
