<!-- Toast (M7-LLD §8.3): polite live region, hides after 2.6 s. -->
<script lang="ts">
  import { onToast } from './ui.ts';
  let text = $state('');
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => onToast((s) => {
    text = s;
    clearTimeout(timer);
    timer = setTimeout(() => (text = ''), 2600);
  }));
</script>

<div class="toast" class:on={!!text} id="toast" role="status" aria-live="polite">{text}</div>
