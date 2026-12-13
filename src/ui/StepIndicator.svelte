<!-- Onboarding step indicator (mockup .steps). The whole line is one dictionary key, e.g. "Step 2 of 3 · Your details". -->
<script lang="ts">
  import { t } from '../i18n/translate.ts';
  let { step, of = 3, label }: { step: number; of?: number; label: string } = $props();
</script>

<div class="steps">
  {#each Array.from({ length: of }, (_, i) => i + 1) as n}
    {#if n > 1}<i style:opacity={n <= step ? 1 : 0.3}></i>{/if}<span class:on={n <= step}>{n}</span>
  {/each}
  <b>{t(`Step ${step} of ${of} · ${label}`)}</b>
</div>
