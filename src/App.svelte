<!-- M7 app root (M7-LLD §3.4): route lives in $state; main.ts render() notifies through onRender. -->
<script lang="ts">
  import Login from './views/Login.svelte';
  import Onboarding from './views/Onboarding.svelte';
  import Shell from './ui/Shell.svelte';
  import Placeholder from './ui/Placeholder.svelte';
  import Budget from './views/Budget.svelte';
  import Dashboard from './views/Dashboard.svelte';
  import Tracker from './views/Tracker.svelte';
  import Reports from './views/Reports.svelte';
  import Lang from './views/settings/Lang.svelte';
  import Fixed from './views/settings/Fixed.svelte';
  import Categories from './views/settings/Categories.svelte';
  import Types from './views/settings/Types.svelte';
  import Prefs from './views/settings/Prefs.svelte';
  import Toast from './ui/Toast.svelte';
  import { currentRoute, onRender } from './main.ts';
  import { getMeta } from './store/local.ts';
  import { getLang } from './i18n/translate.ts';
  import { onboardingStep } from './domain/onboarding.ts';

  let v = $state(0);
  $effect(() => onRender(() => v++));
  const route = $derived.by(() => { void v; return currentRoute(); });
  const base = $derived(route.split('?')[0]);
  const meta = $derived.by(() => { void v; return getMeta(); });
  const onboarded = $derived(onboardingStep(meta) === 'done');
  const look = $derived.by(() => { void v; return getLang() + document.documentElement.dataset.theme; });
</script>

{#if v}
  {#key look}
    {#if route === '#login'}
      <Login />
    {:else if base === '#welcome' || base === '#welcome/income'}
      <div class="center">{#key base}<Onboarding />{/key}</div>
    {:else if onboarded}
      <Shell {route} {meta}>
        {#if base === '#dashboard'}<Dashboard {meta} />
        {:else if base === '#budget'}<Budget {route} {meta} />
        {:else if base === '#tracker'}<Tracker {route} {meta} />
        {:else if base === '#reports'}<Reports {meta} />
        {:else if base === '#settings/fixed'}<Fixed {meta} />
        {:else if base === '#settings/categories'}<Categories {meta} />
        {:else if base === '#settings/types'}<Types {meta} />
        {:else if base === '#settings/prefs'}<Prefs {meta} />
        {:else if base === '#settings/lang'}<Lang />
        {:else if base === '#settings/details'}<Onboarding edit />
        {:else}<Placeholder {route} />{/if}
      </Shell>
    {:else}
      <div class="center"><Placeholder {route} /></div>
    {/if}
  {/key}
{/if}
<Toast />
