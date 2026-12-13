<!-- Modal confirm (M7-LLD §8.3): focus trapped, Esc cancels; typeToConfirm enables Confirm only on exact input (DP §7.5). -->
<script lang="ts">
  import { t } from '../i18n/translate.ts';
  let { title, body, confirmText, typeToConfirm, onclose }:
    { title: string; body: string; confirmText: string; typeToConfirm?: string; onclose: (ok: boolean) => void } = $props();
  let typed = $state('');
  let box: HTMLElement;
  const ok = $derived(!typeToConfirm || typed.trim() === typeToConfirm);

  $effect(() => { (box.querySelector('input,button') as HTMLElement | null)?.focus(); });

  function keydown(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); onclose(false); return; }
    if (e.key !== 'Tab') return;
    const f = [...box.querySelectorAll<HTMLElement>('input,button:not(:disabled)')];
    const i = f.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1)?.focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0]?.focus(); }
  }
</script>

<div class="modal on">
  <div class="card" role="dialog" aria-modal="true" aria-labelledby="cd-title" tabindex="-1" bind:this={box} onkeydown={keydown}>
    <h2 id="cd-title">{t(title)}</h2>
    <p class="mu">{t(body)}</p>
    {#if typeToConfirm}
      <label class="f"><span class="lbl">{t('Type {word} to confirm', { word: typeToConfirm })}</span>
        <input class="in" autocomplete="off" bind:value={typed}></label>
    {/if}
    <div class="ch" style="justify-content:flex-end;margin:16px 0 0">
      <button class="btn" type="button" onclick={() => onclose(false)}>{t('Cancel')}</button>
      <button class="btn pri" type="button" disabled={!ok} onclick={() => onclose(true)}>{t(confirmText)}</button>
    </div>
  </div>
</div>
