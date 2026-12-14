<!-- Sync status chip (M7-LLD §3.5, §6.10). A button only when a tap is needed to get a token. -->
<script lang="ts">
  import { chipText, now, type Status } from '../store/sync.ts';
  import { onAuthState } from '../auth/google.ts';
  import { getMeta } from '../store/local.ts';
  import { t } from '../i18n/translate.ts';
  let { status }: { status: Status } = $props();
  let tick = $state(0);
  $effect(() => { const id = setInterval(() => tick++, 60_000); return () => clearInterval(id); }); // refresh "n min ago"
  let wrong = $state<string | null>(null); // email expected after another account was picked
  $effect(() => onAuthState((s) => { wrong = s.error === 'WRONG_ACCOUNT' ? s.user?.email ?? getMeta()?.profile?.email ?? '' : null; }));
  const text = $derived.by(() => {
    void tick;
    return status.state === 'token' && wrong != null ? t("Choose {email} to back up this account's data.", { email: wrong }) : chipText(status);
  });
  const bad = $derived(status.state !== 'saved' && status.state !== 'saving');
</script>

{#if status.state === 'token'}
  <button class="sync err" type="button" onclick={() => now({ interactive: true })}>{text}</button>
{:else}
  <div class="sync" class:err={bad} role="status">{text}</div>
{/if}
