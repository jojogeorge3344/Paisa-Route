<!-- Stand-in for screens M1–M6 have not built yet.
     shortcut: keeps the phase-1 "Signed in with Google" card and "Sign out" so login.spec.ts stays green; each module replaces its route. -->
<script lang="ts">
  import { t } from '../i18n/translate.ts';
  import { authState } from '../auth/google.ts';
  import { getMeta } from '../store/local.ts';
  import { signOutAll } from '../main.ts';

  let { route }: { route: string } = $props();
  const TITLES: Record<string, string> = {
    '#dashboard': 'Dashboard', '#budget': 'Budget Planner', '#tracker': 'Financial Tracker', '#reports': 'Reports',
    '#settings/fixed': 'Fixed monthly', '#settings/categories': 'Categories', '#settings/types': 'Types',
    '#settings/prefs': 'Preferences', '#settings/lang': 'Language', '#settings/details': 'Your details',
  };
  const title = $derived(TITLES[route.split('?')[0]]);
  const user = $derived(authState().user ?? getMeta()?.profile ?? null);
</script>

{#if title}
  <div class="ph"><h1 tabindex="-1">{t(title)}</h1></div>
  <section class="card"><p class="mu">PaisaFlow is being built. Your budget, tracker and reports will appear here.</p></section>
{:else}
  <section class="card login">
    <div class="who">
      {#if user?.picture}<img alt="" width="40" height="40" src={user.picture}>{/if}
      <span><span class="mu small">{t('Signed in with Google')}</span><b data-nt>{user?.email || user?.name}</b></span>
    </div>
    <p class="mu">PaisaFlow is being built. Your budget, tracker and reports will appear here.</p>
    <button class="btn" type="button" onclick={signOutAll}>{t('Sign out')}</button>
  </section>
{/if}
