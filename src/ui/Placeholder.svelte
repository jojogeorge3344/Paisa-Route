<!-- Stand-in for screens M2 and M5 have not built yet; each module replaces its route. -->
<script lang="ts">
  import { t } from '../i18n/translate.ts';

  let { route }: { route: string } = $props();
  const TITLES: Record<string, string> = {
    '#dashboard': 'Dashboard', '#budget': 'Budget Planner', '#tracker': 'Financial Tracker', '#reports': 'Reports',
    '#settings/fixed': 'Fixed monthly', '#settings/categories': 'Categories', '#settings/types': 'Types',
    '#settings/prefs': 'Preferences', '#settings/lang': 'Language', '#settings/details': 'Your details',
  };
  const title = $derived(TITLES[route.split('?')[0]] ?? '');
</script>

<div class="ph"><h1 tabindex="-1">{t(title)}</h1></div>
<section class="card"><p class="mu">PaisaFlow is being built. Your budget, tracker and reports will appear here.</p></section>
