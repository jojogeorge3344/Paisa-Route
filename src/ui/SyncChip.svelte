<!-- Sync status chip (M7-LLD §3.5, §6.10). A button only when a tap is needed to get a token. -->
<script lang="ts">
  import { chipText, now, type Status } from '../store/sync.ts';
  let { status }: { status: Status } = $props();
  let tick = $state(0);
  $effect(() => { const id = setInterval(() => tick++, 60_000); return () => clearInterval(id); }); // refresh "n min ago"
  const text = $derived.by(() => { void tick; return chipText(status); });
  const bad = $derived(status.state !== 'saved' && status.state !== 'saving');
</script>

{#if status.state === 'token'}
  <button class="sync err" type="button" onclick={() => now({ interactive: true })}>{text}</button>
{:else}
  <div class="sync" class:err={bad} role="status">{text}</div>
{/if}
